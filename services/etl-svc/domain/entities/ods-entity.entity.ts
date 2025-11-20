import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export type ODSEntityType = 'perimeter' | 'map_object' | 'fire_hydrant' | 'building';

export interface ODSEntityAttributes {
  tenantId: UUID;
  integrationId: UUID;
  entityType: ODSEntityType;
  externalId: string;
  externalSource: string;
  entityData: Record<string, unknown>;
  syncMetadata: Record<string, unknown>;
  syncedToTargetSvc: boolean;
  syncedAt: Date | null;
}

export class ODSEntity extends Entity<ODSEntityAttributes> {
  static create(
    attributes: ODSEntityAttributes,
    entityMetadata?: Partial<EntityMetadata>,
  ): ODSEntity {
    const metadata: EntityMetadata = {
      id: entityMetadata?.id ?? new UUID(crypto.randomUUID()),
      createdAt: entityMetadata?.createdAt ?? new Date(),
      updatedAt: entityMetadata?.updatedAt ?? new Date(),
      createdBy: entityMetadata?.createdBy ?? attributes.tenantId,
      updatedBy: entityMetadata?.updatedBy ?? attributes.tenantId,
      isDeleted: entityMetadata?.isDeleted ?? false,
    };

    return new ODSEntity(attributes, metadata);
  }

  markAsSynced(principal: UUID): void {
    this.attributes.syncedToTargetSvc = true;
    this.attributes.syncedAt = new Date();
    this.touch(principal);
  }

  updateSyncMetadata(metadata: Record<string, unknown>, principal: UUID): void {
    this.attributes.syncMetadata = {
      ...this.attributes.syncMetadata,
      ...metadata,
    };
    this.touch(principal);
  }

  get isSynced(): boolean {
    return this.attributes.syncedToTargetSvc;
  }

  get entityType(): ODSEntityType {
    return this.attributes.entityType;
  }
}
