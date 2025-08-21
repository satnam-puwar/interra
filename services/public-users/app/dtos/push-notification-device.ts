import type { PushNotificationDevice } from "@domain/entities/push-notification-device";

export interface PushNotificationDeviceDTO {
  id: string;
  userId: string;
  settingId: string;
  deviceId: string;
  enabled: boolean;
  registeredAt: string;
  createdAt: string;
  updatedAt: string;
}

export function transformPushNotificationDeviceToDTO(
  device: PushNotificationDevice
): PushNotificationDeviceDTO {
  return {
    id: device.id.toString(),
    userId: device.userId.toString(),
    settingId: device.settingId.toString(),
    deviceId: device.deviceId,
    enabled: device.enabled,
    registeredAt: device.registeredAt.toISOString(),
    createdAt: device.createdAt.toISOString(),
    updatedAt: device.updatedAt.toISOString(),
  };
}
