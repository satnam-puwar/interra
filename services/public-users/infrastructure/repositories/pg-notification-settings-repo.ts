import { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotificationSetting } from '@domain/entities/notification-setting';
import { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo';
import type { PublicUsersDB } from '../database/database';

function reconstructNotificationSetting(data: any): NotificationSetting {
  return new NotificationSetting(
    {
      userId: new UUID(data.userId),
      methodId: new UUID(data.methodId),
      triggerId: new UUID(data.triggerId),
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
    const settings = await this._client
      .selectFrom('public_users.user_notification_settings')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute();

    return settings.map(reconstructNotificationSetting);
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
