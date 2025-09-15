import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotificationSetting } from '@domain/entities/notification-setting';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo.interface';
import type { PublicUsersDB } from '../database/database';
import type { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { NotificationMethod } from '@domain/entities/notification-method';
import { NotificationTrigger } from '@domain/entities/notification-trigger';

interface NotificationSettingData {
  id: string;
  userId: string;
  methodId: string;
  triggerId: string;
  enabled: boolean;
  method?: { id: string; name: string } | undefined;
  trigger?: { id: string; name: string } | undefined;
  devices?: PushNotificationDevice[] | undefined;
}

export function reconstructNotificationSetting(data: NotificationSettingData): NotificationSetting {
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
      updatedAt: new Date(), // Placeholder, replace with actual value if available
      createdAt: new Date(), // Placeholder, replace with actual value if available
    },
  );
}

export class PgNotificationSettingsRepository implements INotificationSettingsRepository {
  constructor(private readonly _client: Kysely<PublicUsersDB>) {}

  async getByUserId(
    userId: UUID,
    page: number = 1,
    perPage: number = 10,
  ): Promise<NotificationSetting[]> {
    const userIdStr = userId.attributes.value; // unwrap here
    const dbSettings = this._client
      .selectFrom('public_users.user_notification_settings as s')
      .leftJoin('public_users.notification_methods as m', 'm.id', 's.methodId')
      .leftJoin('public_users.notification_triggers as t', 't.id', 's.triggerId')
      .where('s.userId', '=', userIdStr)
      .select(({ ref }) => [
        ref('s.id').as('id'),
        ref('s.userId').as('userId'),
        ref('s.methodId').as('methodId'),
        ref('s.triggerId').as('triggerId'),
        ref('s.enabled').as('enabled'),
        ref('s.createdAt').as('createdAt'),
        ref('s.updatedAt').as('updatedAt'),
        ref('m.name').as('methodName'),
        ref('t.name').as('triggerName'),
      ])
      .offset((page - 1) * perPage)
      .limit(perPage);

    // console.log(dbSettings.compile().sql);
    // console.log(dbSettings.compile().parameters);
    const rows = await dbSettings.execute();
    if (rows.length > 0) {
      return rows.map(row =>
        reconstructNotificationSetting({
          ...row,
          method: row.methodName != null ? { id: row.methodId, name: row.methodName } : undefined,
          trigger:
            row.triggerName != null ? { id: row.triggerId, name: row.triggerName } : undefined,
        }),
      );
    }

    // // fallback path
    return this.seedDefaults(userId);
  }

  private async seedDefaults(userId: UUID): Promise<NotificationSetting[]> {
    const user = await this._client
      .selectFrom('public_users.users')
      .where('id', '=', userId.attributes.value)
      .select(['id', 'email'])
      .executeTakeFirst();

    if (user?.email == null) {
      return [];
    }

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

    const inserted = await Promise.all([
      this._client
        .insertInto('public_users.user_notification_settings')
        .values({
          id: new UUID().attributes.value,
          userId: userId.attributes.value,
          methodId: emailMethod.id as unknown as string,
          triggerId: userActionTrigger.id as unknown as string,
          enabled: true,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow(),
      this._client
        .insertInto('public_users.user_notification_settings')
        .values({
          id: new UUID().attributes.value,
          userId: userId.attributes.value,
          methodId: pushMethod.id as unknown as string,
          triggerId: userActionTrigger.id as unknown as string,
          enabled: false,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow(),
    ]);

    return [
      reconstructNotificationSetting({
        ...inserted[0],
        method: {
          id: emailMethod.id,
          name: emailMethod.name,
        },
        trigger: {
          id: userActionTrigger.id,
          name: userActionTrigger.name,
        },
      }),
      reconstructNotificationSetting({
        ...inserted[1],
        method: {
          id: pushMethod.id,
          name: pushMethod.name,
        },
        trigger: {
          id: userActionTrigger.id,
          name: userActionTrigger.name,
        },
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
        createdBy: setting.userId.attributes.value,
        updatedBy: setting.userId.attributes.value,
      })
      .onConflict(oc =>
        oc.column('id').doUpdateSet({
          enabled: setting.enabled,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return reconstructNotificationSetting(upserted);
  }

  async getById(id: UUID): Promise<NotificationSetting | null> {
    try {
      const setting = await this._client
        .selectFrom('public_users.user_notification_settings')
        .where('id', '=', id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      return Boolean(setting)
        ? reconstructNotificationSetting(setting as NotificationSettingData)
        : null;
    } catch {
      return null;
    }
  }

  async delete(id: UUID, userId: UUID): Promise<void> {
    await this._client
      .deleteFrom('public_users.user_notification_settings')
      .where('id', '=', id.attributes.value)
      .where('userId', '=', userId.attributes.value)
      .execute();
  }
}
