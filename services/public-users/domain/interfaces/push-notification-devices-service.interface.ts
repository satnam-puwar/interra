import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from '../entities/push-notification-device';

export interface IPushNotificationDeviceService {
  registerDevice(
    userId: UUID,
    settingId: UUID,
    deviceId: string,
    plateform: string,
  ): Promise<PushNotificationDevice>;

  enableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null>;

  disableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null>;

  getDevicesForUser(userId: UUID): Promise<PushNotificationDevice[]>;

  removeDeviceById(id: UUID): Promise<void>;

  removeDeviceByDeviceId(userId: UUID, deviceId: string): Promise<void>;
}
