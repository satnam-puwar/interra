import type { Kysely } from 'kysely';
import type {
  INotificationRepo,
  UserNotificationGlobalPrefsData,
  UserNotificationCategoryPrefsData,
  UserNotificationCategoryPrefs,
} from '@domain/interfaces/notification-repo';
import type { IdentityDatabase } from '../database/database';
import type { UUID } from '@intterra/shared-domain/value-objects';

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
        'identity.user_notification_category_prefs.categoryId',
        'identity.user_notification_category_prefs.emailOverride',
        'identity.user_notification_category_prefs.smsOverride',
        'identity.user_notification_category_prefs.inAppOverride',
        'identity.user_notification_category_prefs.updatedAt',
        'identity.user_notification_category_prefs.createdAt',
        'identity.notification_categories.name as categoryName',
        'identity.notification_categories.code as categoryCode',
        'identity.notification_categories.severity as severity',
        'identity.notification_categories.description as description',
      ])
      .where('userId', '=', userId.attributes.value)
      .execute();

    if (result.length === 0) return null;
    return result.map(row => this.mapToCategoryPrefsData(row));
  }

  private mapToCategoryPrefsData(
    row: UserNotificationCategoryPrefs,
  ): UserNotificationCategoryPrefs {
    void this;
    return {
      userId: row.userId,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryCode: row.categoryCode,
      severity: row.severity,
      description: row.description ?? null,
      emailOverride: row.emailOverride ?? null,
      smsOverride: row.smsOverride ?? null,
      inAppOverride: row.inAppOverride ?? null,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  }

  async getUserNotificationGlobalPrefs(
    userId: UUID,
  ): Promise<UserNotificationGlobalPrefsData | null> {
    void this;
    const result = await this._client
      .selectFrom('identity.user_notification_global_prefs')
      .selectAll()
      .where('userId', '=', userId.attributes.value)
      .executeTakeFirst();
    // Implementation here
    if (!result) return null;
    return {
      userId: result.userId,
      emailEnabled: result.emailEnabled,
      smsEnabled: result.smsEnabled,
      inAppEnabled: result.inAppEnabled,
      phoneVerified: result.phoneVerified,
      emailVerified: result.emailVerified,
      updatedAt: result.updatedAt,
      createdAt: result.createdAt,
    };
  }

  async saveUserNotificationGlobalPrefs(
    globalPrefsData: UserNotificationGlobalPrefsData,
  ): Promise<string | null> {
    const upserted = await this._client
      .insertInto('identity.user_notification_global_prefs')
      .values({
        userId: globalPrefsData.userId,
        emailEnabled: globalPrefsData.emailEnabled,
        smsEnabled: globalPrefsData.smsEnabled,
        inAppEnabled: globalPrefsData.inAppEnabled,
        phoneVerified: globalPrefsData.phoneVerified,
        emailVerified: globalPrefsData.emailVerified,
        updatedAt: globalPrefsData.updatedAt,
        createdAt: globalPrefsData.createdAt,
      })
      .onConflict(oc =>
        oc.columns(['userId']).doUpdateSet({
          emailEnabled: globalPrefsData.emailEnabled,
          smsEnabled: globalPrefsData.smsEnabled,
          inAppEnabled: globalPrefsData.inAppEnabled,
          phoneVerified: globalPrefsData.phoneVerified,
          emailVerified: globalPrefsData.emailVerified,
          updatedAt: globalPrefsData.updatedAt,
        }),
      )
      .returning(['userId'])
      .executeTakeFirst();

    return Promise.resolve(upserted?.userId ?? null);
  }

  // Unified save method (handles both insert and update)
  async saveUserNotificationCategoryPrefs(
    categoryPrefsData: UserNotificationCategoryPrefsData,
  ): Promise<string | null> {
    // Use a single upsert (INSERT ... ON CONFLICT DO UPDATE) to merge insert/update logic
    const upserted = await this._client
      .insertInto('identity.user_notification_category_prefs')
      .values({
        userId: categoryPrefsData.userId,
        categoryId: categoryPrefsData.categoryId,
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
      .returning(['userId'])
      .executeTakeFirst();

    return upserted?.userId ?? null;
  }
}
