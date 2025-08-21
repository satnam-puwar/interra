import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotificationSetting } from '@domain/entities/notification-setting';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo';
import type { PublicUsersDB } from '../database/database';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';

function reconstructNotificationSetting(data: any): NotificationSetting {
  return new NotificationSetting(
    {
      userId: new UUID(data.userId),
      methodId: new UUID(data.methodId),
      triggerId: new UUID(data.triggerId),
      devices: (Array.isArray(data.devices) ? data.devices : []) as PushNotificationDevice[],
      enabled: data.enabled,
    },
    {
      id: new UUID(data.id),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    }
  );
}

export class PgNotificationSettingsRepository implements INotificationSettingsRepository {
  private readonly _client: Kysely<PublicUsersDB>;

  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  async getByUserId(userId: UUID): Promise<NotificationSetting[]> {
    const dbSettings = await this._client
      .selectFrom('public_users.user_notification_settings')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute();

    // if (dbSettings.length === 0) {
    //   const getUser = await this._client
    //     .selectFrom('public_users.users')
    //     .where('id', '=', userId.attributes.value)
    //     .selectAll()
    //     .executeTakeFirst();

    //   if ((getUser?.email) != null) {
    //     const emaiMethodId = await this._client
    //       .selectFrom('public_users.notification_methods')
    //       .where('name', '=', 'email')
    //       .select('id')
    //       .executeTakeFirst();
    //     const userActionTriggerId = await this._client
    //       .selectFrom('public_users.notification_triggers')
    //       .where('name', '=', 'user_action')
    //       .select('id')
    //       .executeTakeFirst();

    //     if (!emaiMethodId || !userActionTriggerId) {
    //       throw new Error('Required notification method or trigger not found');
    //     }

    //     // const methodIdStr = emaiMethodId.id.toString?.() ?? emaiMethodId.id.attributes.value;
    //     // const triggerIdStr = userActionTriggerId.id.toString?.() ?? userActionTriggerId.id.attributes.value;
    //     const newId = new UUID();
    //     const now = new Date();

    //     const inserted = await this._client
    //       .insertInto('public_users.user_notification_settings')
    //       .values({
    //         id: newId.attributes.value,
    //         userId: userId.attributes.value,
    //         methodId: emaiMethodId.id, // 👈 string, not UUID object
    //         triggerId: userActionTriggerId.id,
    //         enabled: true,
    //         createdAt: now,
    //         updatedAt: now,
    //         createdBy: userId.attributes.value,
    //         updatedBy: userId.attributes.value,
    //       })
    //       .returningAll()
    //       .executeTakeFirstOrThrow();

    //     return [reconstructNotificationSetting(inserted)];
    //   }
    //   return [];
    // }

    return dbSettings.map(reconstructNotificationSetting);
  }

  async save(setting: NotificationSetting): Promise<NotificationSetting> {
    const existingSetting = await this._client
      .selectFrom('public_users.user_notification_settings')
      .where('id', '=', setting.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingSetting) {
      const updated = await this._client
        .updateTable('public_users.user_notification_settings')
        .set({
          enabled: setting.enabled,
          updatedAt: new Date(),
          updatedBy: setting.updatedBy.attributes.value,
        })
        .where('id', '=', setting.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructNotificationSetting(updated);
    }

    const inserted = await this._client
      .insertInto('public_users.user_notification_settings')
      .values({
        id: setting.id.attributes.value,
        userId: setting.userId.attributes.value,
        methodId: setting.methodId.attributes.value,
        triggerId: setting.triggerId.attributes.value,
        enabled: setting.enabled,
        createdBy: setting.createdBy.attributes.value,
        updatedBy: setting.updatedBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return reconstructNotificationSetting(inserted);
  }

  async getById(id: UUID): Promise<NotificationSetting | null> {
    const setting = await this._client
      .selectFrom('public_users.user_notification_settings')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return setting ? reconstructNotificationSetting(setting) : null;
  }

  async delete(id: UUID): Promise<void> {
    await this._client
      .deleteFrom('public_users.user_notification_settings')
      .where('id', '=', id.attributes.value)
      .execute();
  }
}
