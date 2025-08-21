import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PushNotificationDeviceAttributes {
  settingId: UUID;
  userId: UUID;
  deviceId: string;
  plateform: string;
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

  get plateform(): string {
    return this.attributes.plateform;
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
      plateform?: string;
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
        plateform: attributes.plateform ?? 'unknown',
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
