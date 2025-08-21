import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from './push-notification-device';

export interface NotificationSettingAttributes {
  userId: UUID;
  methodId: UUID;
  triggerId: UUID;
  enabled: boolean;
  devices?: PushNotificationDevice[]; // relation
}

export class NotificationSetting extends Entity<NotificationSettingAttributes> {
  get userId(): UUID {
    return this.attributes.userId;
  }

  get methodId(): UUID {
    return this.attributes.methodId;
  }

  get triggerId(): UUID {
    return this.attributes.triggerId;
  }

  get enabled(): boolean {
    return this.attributes.enabled;
  }

  get devices(): PushNotificationDevice[] {
    return this.attributes.devices ?? [];
  }

  toggleEnabled(): void {
    this.attributes.enabled = !this.attributes.enabled;
  }

  addDevice(device: PushNotificationDevice): void {
    this.attributes.devices ??= [];
    const existingDevice = this.attributes.devices.find(d => d.deviceId === device.deviceId);
    if (existingDevice) {
      return; // Device already exists, no need to add again
    }
    this.attributes.devices.push(device);
  }

  static create(
    attributes: {
      userId: UUID;
      methodId: UUID;
      triggerId: UUID;
      enabled?: boolean;
      devices?: PushNotificationDevice[];
    },
    createdBy: UUID
  ): NotificationSetting {
    return new NotificationSetting(
      {
        userId: attributes.userId,
        methodId: attributes.methodId,
        triggerId: attributes.triggerId,
        enabled: attributes.enabled ?? true,
        devices: attributes.devices ?? [],
      },
      {
        createdBy,
        updatedBy: createdBy,
      }
    );
  }
}
