import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from '../entities/push-notification-device';

export interface IPushNotificationDevicesRepository {
  save(device: PushNotificationDevice): Promise<PushNotificationDevice>;

  findByUserId(userId: UUID): Promise<PushNotificationDevice[]>;

  findByDeviceId(deviceId: string): Promise<PushNotificationDevice | null>;

  deleteById(id: UUID): Promise<void>;

  deleteByDeviceId(deviceId: string): Promise<void>;
}
