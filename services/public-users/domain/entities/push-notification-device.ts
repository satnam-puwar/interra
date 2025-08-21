import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PushNotificationDeviceAttributes {
  settingId: UUID;
  userId: UUID;
  deviceId: string;
  platform: string;
  enabled: boolean;
  registeredAt: Date;
}

export class PushNotificationDevice extends Entity<PushNotificationDeviceAttributes> {
  get settingId(): UUID {
    return this.attributes.settingId;
  }

  get userId(): UUID {
    return this.attributes.userId;
  }

  get deviceId(): string {
    return this.attributes.deviceId;
  }

  get platform(): string {
    return this.attributes.platform;
  }

  get enabled(): boolean {
    return this.attributes.enabled;
  }

  get registeredAt(): Date {
    return this.attributes.registeredAt;
  }

  toggleEnabled(): void {
    this.attributes.enabled = !this.attributes.enabled;
  }

  static create(
    attributes: {
      settingId: UUID;
      userId: UUID;
      deviceId: string;
      platform?: string;
      enabled?: boolean;
      registeredAt?: Date;
    },
    createdBy: UUID,
  ): PushNotificationDevice {
    return new PushNotificationDevice(
      {
        settingId: attributes.settingId,
        userId: attributes.userId,
        deviceId: attributes.deviceId,
        platform: attributes.platform ?? 'unknown',
        enabled: attributes.enabled ?? true,
        registeredAt: attributes.registeredAt ?? new Date(),
      },
      {
        createdBy,
        updatedBy: createdBy,
      },
    );
  }
}
