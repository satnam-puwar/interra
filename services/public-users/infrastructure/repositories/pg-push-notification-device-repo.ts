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

  const idRaw = data.id;
  const userIdRaw = data.userId ?? data.user_id;
  const settingIdRaw = data.settingId ?? data.setting_id;
  const deviceIdRaw = data.deviceId ?? data.device_id;
  const platform = data.platform ?? 'unknown';
  const enabled = data.enabled ?? true;
  const registeredAtRaw = data.registeredAt ?? data.registered_at;
  const createdAtRaw = data.createdAt ?? data.created_at;
  const updatedAtRaw = data.updatedAt ?? data.updated_at;
  const createdByRaw = data.createdBy ?? data.created_by;
  const updatedByRaw = data.updatedBy ?? data.updated_by;

  if (!Boolean(idRaw) || !Boolean(userIdRaw) || !Boolean(settingIdRaw) || !Boolean(deviceIdRaw)) {
    throw new Error('Missing required fields (id, userId, settingId, deviceId)');
  }
  if (
    !Boolean(createdAtRaw) ||
    !Boolean(updatedAtRaw) ||
    !Boolean(registeredAtRaw) ||
    !Boolean(createdByRaw) ||
    !Boolean(updatedByRaw)
  ) {
    throw new Error(
      'Missing audit fields (createdAt, updatedAt, registeredAt, createdBy, updatedBy)',
    );
  }
  const registeredAt = new Date(registeredAtRaw);
  const createdAt = new Date(createdAtRaw);
  const updatedAt = new Date(updatedAtRaw);
  if (
    Number.isNaN(registeredAt.getTime()) ||
    Number.isNaN(createdAt.getTime()) ||
    Number.isNaN(updatedAt.getTime())
  ) {
    throw new Error('Invalid date values in push_notification_devices row');
  }

  return new PushNotificationDevice(
    {
      userId: new UUID(userIdRaw),
      settingId: new UUID(settingIdRaw),
      deviceId: deviceIdRaw,
      platform,
      enabled,
      registeredAt,
    },
    {
      id: new UUID(idRaw),
      createdAt,
      updatedAt,
      createdBy: new UUID(createdByRaw),
      updatedBy: new UUID(updatedByRaw),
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
