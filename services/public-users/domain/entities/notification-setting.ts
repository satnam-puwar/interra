import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PushNotificationDevice } from './push-notification-device';
import type { NotificationMethod } from './notification-method';
import type { NotificationTrigger } from './notification-trigger';

export interface NotificationSettingAttributes {
  userId: UUID;
  methodId: UUID;
  triggerId: UUID;
  enabled: boolean;
  method?: NotificationMethod | undefined; // relation to notification method
  trigger?: NotificationTrigger | undefined; // relation to notification trigger
  devices?: PushNotificationDevice[]; // relation to push notification devices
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

  get method(): NotificationMethod | undefined {
    return this.attributes.method;
  }

  get trigger(): NotificationTrigger | undefined {
    return this.attributes.trigger ?? undefined;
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
      method?: NotificationMethod;
      trigger?: NotificationTrigger;
      devices?: PushNotificationDevice[];
    },
    createdBy: UUID,
  ): NotificationSetting {
    return new NotificationSetting(
      {
        userId: attributes.userId,
        methodId: attributes.methodId,
        triggerId: attributes.triggerId,
        enabled: attributes.enabled ?? true,
        method: attributes.method,
        trigger: attributes.trigger,
        devices: attributes.devices ?? [],
      },
      {
        createdBy,
        updatedBy: createdBy,
      },
    );
  }
}
