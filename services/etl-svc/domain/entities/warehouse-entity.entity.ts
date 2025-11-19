import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export type WarehouseEntityType = 'perimeter' | 'map_object' | 'fire_hydrant' | 'building';

export interface WarehouseEntityAttributes {
  tenantId: UUID;
  integrationId: UUID;
  entityType: WarehouseEntityType;
  externalId: string;
  externalSource: string;
  entityData: Record<string, unknown>;
  syncMetadata: Record<string, unknown>;
  syncedToTargetSvc: boolean;
  syncedAt: Date | null;
}

export class WarehouseEntity extends Entity<WarehouseEntityAttributes> {
  static create(
    attributes: WarehouseEntityAttributes,
    entityMetadata?: Partial<EntityMetadata>,
  ): WarehouseEntity {
    const metadata: EntityMetadata = {
      id: entityMetadata?.id ?? new UUID(crypto.randomUUID()),
      createdAt: entityMetadata?.createdAt ?? new Date(),
      updatedAt: entityMetadata?.updatedAt ?? new Date(),
      createdBy: entityMetadata?.createdBy ?? attributes.tenantId,
      updatedBy: entityMetadata?.updatedBy ?? attributes.tenantId,
      isDeleted: entityMetadata?.isDeleted ?? false,
    };

    return new WarehouseEntity(attributes, metadata);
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

  get entityType(): WarehouseEntityType {
    return this.attributes.entityType;
  }
}
