import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { IPushNotificationDevicesRepository } from '@domain/interfaces/push-notification-devices-repo.interface';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper: reconstruct entity from DB row
export function reconstructPushNotificationDevice(
  data: Record<string, unknown>,
): PushNotificationDevice {
  if (typeof data !== 'object' || data === null) {
    throw new Error('Invalid PushNotificationDevice data from database');
  }

  // Accept both camelCase and snake_case for all fields
  const idRaw = data.id ?? data.ID;
  const userIdRaw = data.userId ?? data.user_id;
  const settingIdRaw = data.settingId ?? data.setting_id;
  const deviceIdRaw = data.deviceId ?? data.device_id;
  const platform = typeof data.platform === 'string' ? data.platform : 'unknown';
  const enabled = typeof data.enabled === 'boolean' ? data.enabled : true;
  const registeredAtRaw = data.registeredAt ?? data.registered_at;
  const createdAtRaw = data.createdAt ?? data.created_at;
  const updatedAtRaw = data.updatedAt ?? data.updated_at;
  const createdByRaw = data.createdBy ?? data.created_by;
  const updatedByRaw = data.updatedBy ?? data.updated_by;

  // Explicitly check for null, undefined, or empty string for required fields
  const missingRequired =
    idRaw === undefined ||
    idRaw === null ||
    idRaw === '' ||
    userIdRaw === undefined ||
    userIdRaw === null ||
    userIdRaw === '' ||
    settingIdRaw === undefined ||
    settingIdRaw === null ||
    settingIdRaw === '' ||
    deviceIdRaw === undefined ||
    deviceIdRaw === null ||
    deviceIdRaw === '';
  if (missingRequired) {
    throw new Error('Missing required fields (id, userId, settingId, deviceId)');
  }

  // Explicitly check for null, undefined, or empty string for audit fields
  const missingAudit =
    createdAtRaw === undefined ||
    createdAtRaw === null ||
    createdAtRaw === '' ||
    updatedAtRaw === undefined ||
    updatedAtRaw === null ||
    updatedAtRaw === '' ||
    registeredAtRaw === undefined ||
    registeredAtRaw === null ||
    registeredAtRaw === '' ||
    createdByRaw === undefined ||
    createdByRaw === null ||
    createdByRaw === '' ||
    updatedByRaw === undefined ||
    updatedByRaw === null ||
    updatedByRaw === '';
  if (missingAudit) {
    throw new Error(
      'Missing audit fields (createdAt, updatedAt, registeredAt, createdBy, updatedBy)',
    );
  }

  // Validate date fields
  const registeredAt = new Date(registeredAtRaw as string | number | Date);
  const createdAt = new Date(createdAtRaw as string | number | Date);
  const updatedAt = new Date(updatedAtRaw as string | number | Date);
  if (
    Number.isNaN(registeredAt.getTime()) ||
    Number.isNaN(createdAt.getTime()) ||
    Number.isNaN(updatedAt.getTime())
  ) {
    throw new Error('Invalid date values in push_notification_devices row');
  }

  // Defensive: always convert to string and trim for UUID/deviceId
  const userIdStr =
    typeof userIdRaw === 'string' || typeof userIdRaw === 'number' ? String(userIdRaw).trim() : '';
  const settingIdStr =
    typeof settingIdRaw === 'string' || typeof settingIdRaw === 'number'
      ? String(settingIdRaw).trim()
      : '';
  const deviceIdStr =
    typeof deviceIdRaw === 'string' || typeof deviceIdRaw === 'number'
      ? String(deviceIdRaw).trim()
      : '';

  return new PushNotificationDevice({
    userId: new UUID(userIdStr),
    settingId: new UUID(settingIdStr),
    deviceId: deviceIdStr,
    platform,
    enabled,
    registeredAt,
  });
}

export class PgPushNotificationDevicesRepository implements IPushNotificationDevicesRepository {
  constructor(private readonly db: Kysely<PublicUsersDB>) {}

  async save(device: PushNotificationDevice): Promise<PushNotificationDevice> {
    const existing = await this.db
      .selectFrom('public_users.push_notification_devices')
      .selectAll()
      .where('id', '=', device.id.attributes.value)
      .executeTakeFirst();

    if (existing != null || existing != undefined) {
      // UPDATE
      const updated = await this.db
        .updateTable('public_users.push_notification_devices')
        .set({
          userId: device.attributes.userId.attributes.value,
          settingId: device.attributes.settingId.attributes.value,
          deviceId: device.attributes.deviceId,
          platform: device.attributes.platform,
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
          platform: device.attributes.platform,
          enabled: device.attributes.enabled,
          registeredAt: device.attributes.registeredAt,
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

    return result !== undefined ? reconstructPushNotificationDevice(result) : null;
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
