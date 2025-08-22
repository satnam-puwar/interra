import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { IPushNotificationDevicesRepository } from '@domain/interfaces/push-notification-devices-repo.interface';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper: reconstruct entity from DB row
export function reconstructPushNotificationDevice(data: any): PushNotificationDevice {
  if (typeof data !== 'object') {
    throw new Error('Invalid PushNotificationDevice data from database');
  }

  const userId = data.userId ?? data.user_id;
  const settingId = data.settingId ?? data.setting_id;
  const deviceId = data.deviceId ?? data.device_id;
  const platform = data.platform ?? data.platform ?? 'unknown'; // Default to 'unknown' if not provided
  const enabled = data.enabled ?? true;
  const registeredAt = data.registeredAt ?? data.registered_at;
  const createdAt = data.createdAt ?? data.created_at;
  const updatedAt = data.updatedAt ?? data.updated_at;

  if (userId === undefined || settingId === undefined || deviceId === undefined) {
    throw new Error('Missing required fields (userId, settingId, deviceId)');
  }

  return new PushNotificationDevice(
    {
      userId: new UUID(userId),
      settingId: new UUID(settingId),
      deviceId,
      platform,
      enabled,
      registeredAt: new Date(registeredAt),
    },
    {
      id: new UUID(data.id),
      createdAt: createdAt !== undefined && createdAt !== null ? new Date(createdAt) : new Date(),
      updatedAt: updatedAt !== undefined && updatedAt !== null ? new Date(updatedAt) : new Date(),
      createdBy: new UUID(data.created_by ?? data.createdBy),
      updatedBy: new UUID(data.updated_by ?? data.updatedBy),
    },
  );
}

export class PgPushNotificationDevicesRepository implements IPushNotificationDevicesRepository {
  constructor(private readonly db: Kysely<PublicUsersDB>) {}

  async save(device: PushNotificationDevice): Promise<PushNotificationDevice> {
    const existing = await this.db
      .selectFrom('public_users.push_notification_devices')
      .selectAll()
      .where('id', '=', device.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      // UPDATE
      const updated = await this.db
        .updateTable('public_users.push_notification_devices')
        .set({
          userId: device.attributes.userId.attributes.value,
          settingId: device.attributes.settingId.attributes.value,
          deviceId: device.attributes.deviceId,
          enabled: device.attributes.enabled,
          updatedAt: new Date(),
        })
        .where('id', '=', device.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructPushNotificationDevice(updated);
    } else {
      // INSERT
      const inserted = await this.db
        .insertInto('public_users.push_notification_devices')
        .values({
          id: device.id.attributes.value,
          userId: device.attributes.userId.attributes.value,
          settingId: device.attributes.settingId.attributes.value,
          deviceId: device.attributes.deviceId,
          platform: device.attributes.platform ?? 'unknown', // Default to 'unknown' if not provided
          enabled: device.attributes.enabled,
          registeredAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: device.createdBy.attributes.value,
          updatedBy: device.updatedBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructPushNotificationDevice(inserted);
    }
  }

  async findByUserId(userId: UUID): Promise<PushNotificationDevice[]> {
    const results = await this.db
      .selectFrom('public_users.push_notification_devices')
      .selectAll()
      .where('userId', '=', userId.attributes.value)
      .execute();

    return results.map(r => reconstructPushNotificationDevice(r));
  }

  async findByUserAndDeviceId(
    userId: UUID,
    deviceId: string,
  ): Promise<PushNotificationDevice | null> {
    const result = await this.db
      .selectFrom('public_users.push_notification_devices')
      .selectAll()
      .where('userId', '=', userId.attributes.value)
      .where('deviceId', '=', deviceId)
      .executeTakeFirst();

    return result ? reconstructPushNotificationDevice(result) : null;
  }

  async deleteById(id: UUID): Promise<void> {
    await this.db
      .deleteFrom('public_users.push_notification_devices')
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async deleteByDeviceId(userId: UUID, deviceId: string): Promise<void> {
    await this.db
      .deleteFrom('public_users.push_notification_devices')
      .where('userId', '=', userId.attributes.value)
      .where('deviceId', '=', deviceId)
      .execute();
  }
}
