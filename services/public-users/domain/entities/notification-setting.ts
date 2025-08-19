import { Entity } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationSettingAttributes {
  userId: UUID;
  methodId: UUID;
  triggerId: UUID;
  deviceIds?: string[] | null;
  enabled: boolean;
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
  get deviceIds(): string[] {
    return this.attributes.deviceIds || [];
  }

  get enabled(): boolean {
    return this.attributes.enabled;
  }

  toggleEnabled(): void {
    this.attributes.enabled = !this.attributes.enabled;
  }

  static create(
    attributes: {
      userId: UUID;
      methodId: UUID;
      triggerId: UUID;
      deviceIds?: string[] | null;
      enabled?: boolean;
    },
    createdBy: UUID
  ): NotificationSetting {
    return new NotificationSetting(
      {
        userId: attributes.userId,
        methodId: attributes.methodId,
        triggerId: attributes.triggerId,
        deviceIds: attributes.deviceIds || [],
        enabled: attributes.enabled ?? true,
      },
      {
        createdBy,
        updatedBy: createdBy
      }
    );
  }
}
