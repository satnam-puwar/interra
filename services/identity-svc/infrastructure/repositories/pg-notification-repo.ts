import type { Kysely } from 'kysely';
import type {
  INotificationRepo,
  UserNotificationGlobalPrefsData,
  UserNotificationCategoryPrefsData,
  UserNotificationCategoryPrefs,
  UserNotificationGlobalPrefs,
  GlobalNotificationPrefs,
} from '@domain/interfaces/notification-repo';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgNotificationRepo implements INotificationRepo {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async getUserNotificationCategoryPrefs(
    userId: UUID,
  ): Promise<UserNotificationCategoryPrefs[] | null> {
    const result = await this._client
      .selectFrom('identity.user_notification_category_prefs')
      .innerJoin(
        'identity.notification_categories',
        'identity.user_notification_category_prefs.categoryId',
        'identity.notification_categories.id',
      )
      .select([
        'identity.user_notification_category_prefs.userId',
        'identity.user_notification_category_prefs.categoryId as categoryId',
        'identity.user_notification_category_prefs.emailOverride',
        'identity.user_notification_category_prefs.smsOverride',
        'identity.user_notification_category_prefs.inAppOverride',
        'identity.notification_categories.name as categoryName',
        'identity.notification_categories.code as categoryCode',
        'identity.notification_categories.severity as severity',
        'identity.notification_categories.description as description',
      ])
      .where('identity.user_notification_category_prefs.userId', '=', userId.attributes.value)
      .execute();

    if (result.length === 0) {
      return null;
    }

    return result.map(row => {
      return this.mapToCategoryPrefsData({ ...row, categoryId: new UUID(row.categoryId) });
    });
  }

  private mapToCategoryPrefsData(
    row: UserNotificationCategoryPrefs,
  ): UserNotificationCategoryPrefs {
    void this;
    return {
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryCode: row.categoryCode,
      severity: row.severity,
      description: row.description,
      emailOverride: row.emailOverride ?? null,
      smsOverride: row.smsOverride ?? null,
      inAppOverride: row.inAppOverride ?? null,
    };
  }

  async getUserNotificationGlobalPrefs(userId: UUID): Promise<UserNotificationGlobalPrefs | null> {
    void this;
    const result = await this._client
      .selectFrom('identity.user_notification_global_prefs')
      .selectAll()
      .where('userId', '=', userId.attributes.value)
      .executeTakeFirst();

    if (result === null || result === undefined) {
      return null;
    }
    return {
      emailEnabled: result.emailEnabled,
      smsEnabled: result.smsEnabled,
      inAppEnabled: result.inAppEnabled,
    };
  }

  async saveUserNotificationGlobalPrefs(
    globalPrefsData: UserNotificationGlobalPrefsData,
  ): Promise<GlobalNotificationPrefs | null> {
    console.log('Saving global prefs for userId:', globalPrefsData.userId.attributes.value);
    const upserted = await this._client
      .insertInto('identity.user_notification_global_prefs')
      .values({
        userId: globalPrefsData.userId.attributes.value,
        emailEnabled: globalPrefsData.emailEnabled,
        smsEnabled: globalPrefsData.smsEnabled,
        inAppEnabled: globalPrefsData.inAppEnabled,
        updatedAt: globalPrefsData.updatedAt,
        createdAt: globalPrefsData.createdAt,
      })
      .onConflict(oc =>
        oc.columns(['userId']).doUpdateSet({
          emailEnabled: globalPrefsData.emailEnabled,
          smsEnabled: globalPrefsData.smsEnabled,
          inAppEnabled: globalPrefsData.inAppEnabled,
          updatedAt: globalPrefsData.updatedAt,
        }),
      )
      .returning(['emailEnabled', 'smsEnabled', 'inAppEnabled'])
      .executeTakeFirst();

    if (!upserted) {
      return null;
    }
    return {
      emailEnabled: upserted.emailEnabled,
      smsEnabled: upserted.smsEnabled,
      inAppEnabled: upserted.inAppEnabled,
    };
  }

  // Unified save method (handles both insert and update)
  async saveUserNotificationCategoryPrefs(
    categoryPrefsData: UserNotificationCategoryPrefsData,
  ): Promise<UserNotificationCategoryPrefs | null> {
    // Defensive: check for required input

    const upserted = await this._client
      .insertInto('identity.user_notification_category_prefs')
      .values({
        userId: categoryPrefsData.userId.attributes.value,
        categoryId: categoryPrefsData.categoryId.attributes.value,
        emailOverride: categoryPrefsData.emailOverride,
        smsOverride: categoryPrefsData.smsOverride,
        inAppOverride: categoryPrefsData.inAppOverride,
        updatedAt: categoryPrefsData.updatedAt,
        createdAt: categoryPrefsData.createdAt,
      })
      .onConflict(oc =>
        oc.columns(['userId', 'categoryId']).doUpdateSet({
          emailOverride: categoryPrefsData.emailOverride,
          smsOverride: categoryPrefsData.smsOverride,
          inAppOverride: categoryPrefsData.inAppOverride,
          updatedAt: categoryPrefsData.updatedAt,
        }),
      )
      .returning(['categoryId', 'emailOverride', 'smsOverride', 'inAppOverride'])
      .executeTakeFirst();

    if (upserted?.categoryId == null || upserted.categoryId === '' || upserted === undefined) {
      return null;
    }

    const categoryDetails = await this._client
      .selectFrom('identity.notification_categories')
      .select(['name as categoryName', 'code as categoryCode', 'severity', 'description'])
      .where('id', '=', categoryPrefsData.categoryId.attributes.value)
      .executeTakeFirst();

    if (categoryDetails !== null && categoryDetails !== undefined) {
      return {
        categoryId: new UUID(upserted.categoryId),
        emailOverride: upserted.emailOverride,
        smsOverride: upserted.smsOverride,
        inAppOverride: upserted.inAppOverride,
        description: categoryDetails.description,
        severity: categoryDetails.severity,
        categoryName: categoryDetails.categoryName,
        categoryCode: categoryDetails.categoryCode,
      };
    }
    return null;
  }
}
