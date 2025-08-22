import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotificationSetting } from '@domain/entities/notification-setting';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo.interface';
import type { PublicUsersDB } from '../database/database';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { NotificationMethod } from '@domain/entities/notification-method';
import { NotificationTrigger } from '@domain/entities/notification-trigger';

function reconstructNotificationSetting(data: any): NotificationSetting {
  return new NotificationSetting(
    {
      userId: new UUID(data.userId),
      methodId: new UUID(data.methodId),
      triggerId: new UUID(data.triggerId),
      method:
        data.method !== null && data.method !== undefined
          ? NotificationMethod.create(new UUID(data.method.id), data.method.name)
          : undefined,

      trigger:
        data.trigger !== null && data.trigger !== undefined
          ? NotificationTrigger.create(new UUID(data.trigger.id), data.trigger.name)
          : undefined,
      devices: (Array.isArray(data.devices) ? data.devices : []) as PushNotificationDevice[],
      enabled: data.enabled,
    },
    {
      id: new UUID(data.id),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    },
  );
}

export class PgNotificationSettingsRepository implements INotificationSettingsRepository {
  private readonly _client: Kysely<PublicUsersDB>;

  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  async getByUserId(
    userId: UUID,
    page: number = 1,
    perPage: number = 10,
  ): Promise<NotificationSetting[]> {
    // 1. Fetch settings with left join on method + trigger
    const dbSettings = await this._client
      .selectFrom('public_users.user_notification_settings as s')
      .leftJoin('public_users.notification_methods as m', 'm.id', 's.methodId')
      .leftJoin('public_users.notification_triggers as t', 't.id', 's.triggerId')
      .where('s.userId', '=', userId.attributes.value)
      .select([
        's.id',
        's.userId',
        's.methodId',
        's.triggerId',
        's.enabled',
        's.createdAt',
        's.updatedAt',
        's.createdBy',
        's.updatedBy',
        'm.name as methodName',
        't.name as triggerName',
      ])
      .offset((page - 1) * perPage)
      .limit(perPage)
      .execute();

    if (dbSettings.length > 0) {
      return dbSettings.map(row =>
        reconstructNotificationSetting({
          ...row,
          method: row.methodId ? { id: row.methodId, name: row.methodName } : undefined,
          trigger: row.triggerId ? { id: row.triggerId, name: row.triggerName } : undefined,
        }),
      );
    }

    // No settings → check user
    const user = await this._client
      .selectFrom('public_users.users')
      .where('id', '=', userId.attributes.value)
      .select(['id', 'email'])
      .executeTakeFirst();

    if (user?.email == null) {
      return [];
    }

    // Get email method + push method + user_action trigger
    const [emailMethod, pushMethod, userActionTrigger] = await Promise.all([
      this._client
        .selectFrom('public_users.notification_methods')
        .where('name', '=', 'email')
        .select(['id', 'name'])
        .executeTakeFirst(),
      this._client
        .selectFrom('public_users.notification_methods')
        .where('name', '=', 'push')
        .select(['id', 'name'])
        .executeTakeFirst(),
      this._client
        .selectFrom('public_users.notification_triggers')
        .where('name', '=', 'user_action')
        .select(['id', 'name'])
        .executeTakeFirst(),
    ]);

    if (!emailMethod || !pushMethod || !userActionTrigger) {
      throw new Error('Required notification method or trigger not found');
    }

    const now = new Date();
    const insertedEmailSetting = await this._client
      .insertInto('public_users.user_notification_settings')
      .values({
        id: new UUID().attributes.value,
        userId: userId.attributes.value,
        methodId: emailMethod.id as unknown as string,
        triggerId: userActionTrigger.id as unknown as string,
        enabled: true,
        createdAt: now,
        updatedAt: now,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const insertedPushSetting = await this._client
      .insertInto('public_users.user_notification_settings')
      .values({
        id: new UUID().attributes.value,
        userId: userId.attributes.value,
        methodId: pushMethod.id as unknown as string,
        triggerId: userActionTrigger.id as unknown as string,
        enabled: true,
        createdAt: now,
        updatedAt: now,
        createdBy: userId.attributes.value,
        updatedBy: userId.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 5. Hydrate inserted with method + trigger for reconstruction
    return [
      reconstructNotificationSetting({
        ...insertedEmailSetting,
        method: { id: emailMethod.id, name: emailMethod.name },
        trigger: { id: userActionTrigger.id, name: userActionTrigger.name },
      }),
      reconstructNotificationSetting({
        ...insertedPushSetting,
        method: { id: pushMethod.id, name: pushMethod.name },
        trigger: { id: userActionTrigger.id, name: userActionTrigger.name },
      }),
    ];
  }

  async save(setting: NotificationSetting): Promise<NotificationSetting> {
    const upserted = await this._client
      .insertInto('public_users.user_notification_settings')
      .values({
        id: setting.id.attributes.value,
        userId: setting.userId.attributes.value,
        methodId: setting.methodId.attributes.value,
        triggerId: setting.triggerId.attributes.value,
        enabled: setting.enabled,
        createdBy: setting.createdBy.attributes.value,
        updatedBy: setting.updatedBy.attributes.value,
        updatedAt: new Date(),
      })
      .onConflict(oc =>
        oc.column('id').doUpdateSet({
          enabled: setting.enabled,
          updatedAt: new Date(),
          updatedBy: setting.updatedBy.attributes.value,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return reconstructNotificationSetting(upserted);
  }

  async getById(id: UUID): Promise<NotificationSetting | null> {
    const setting = await this._client
      .selectFrom('public_users.user_notification_settings')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return setting ? reconstructNotificationSetting(setting) : null;
  }

  async delete(id: UUID, userId: UUID): Promise<void> {
    await this._client
      .deleteFrom('public_users.user_notification_settings')
      .where('id', '=', id.attributes.value)
      .where('userId', '=', userId.attributes.value)
      .execute();
  }
}
