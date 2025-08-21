import type { PushNotificationDevice } from '@domain/entities/push-notification-device';

export interface PushNotificationDeviceDTO {
  id: string;
  userId: string;
  settingId: string;
  deviceId: string;
  plateform: string;
  enabled: boolean;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
}

export function transformPushNotificationDeviceToDTO(
  device: PushNotificationDevice,
): PushNotificationDeviceDTO {
  return {
    id: device.id.attributes.value,
    userId: device.userId.attributes.value,
    settingId: device.settingId.attributes.value,
    deviceId: device.deviceId,
    plateform: device.plateform,
    enabled: device.enabled,
    registeredAt: device.registeredAt.toISOString(),
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  };
}
