import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface TenantTncSettingsAttributes {
  tenantId: string;
  isEnabled: boolean;
  lastUpdatedBy: UUID | null;
  updatedAt: Date | null;
}

export class TenantTncSettings extends Entity<TenantTncSettingsAttributes> {
  static create(
    attributes: {
      tenantId: string;
      isEnabled: boolean;
      lastUpdatedBy?: UUID;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): TenantTncSettings {
    return new TenantTncSettings(
      {
        tenantId: attributes.tenantId,
        isEnabled: attributes.isEnabled,
        lastUpdatedBy: attributes.lastUpdatedBy ?? null,
        updatedAt: new Date(),
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  get tenantId(): string {
    return this.attributes.tenantId;
  }

  get isEnabled(): boolean {
    return this.attributes.isEnabled;
  }

  get lastUpdatedBy(): UUID | null {
    return this.attributes.lastUpdatedBy;
  }

  enable(actorId: UUID): void {
    this.attributes.isEnabled = true;
    this.attributes.lastUpdatedBy = actorId;
    this.attributes.updatedAt = new Date();
    this.touch(actorId);
  }

  disable(actorId: UUID): void {
    this.attributes.isEnabled = false;
    this.attributes.lastUpdatedBy = actorId;
    this.attributes.updatedAt = new Date();
    this.touch(actorId);
  }
}
