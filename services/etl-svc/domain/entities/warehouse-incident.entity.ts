import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface WarehouseIncidentAttributes {
  tenantId: UUID;
  externalId: string;
  externalSource: string;
  incidentNumber: string;
  description: string | null;
  status: string;
  locationAddress: string | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  occurredAt: Date;
  rawData: Record<string, unknown>;
  syncedToIncidentSvc: boolean;
  syncedAt: Date | null;
}

export class WarehouseIncident extends Entity<WarehouseIncidentAttributes> {
  static create(
    attributes: WarehouseIncidentAttributes,
    entityMetadata?: Partial<EntityMetadata>,
  ): WarehouseIncident {
    const metadata: EntityMetadata = {
      id: entityMetadata?.id ?? new UUID(crypto.randomUUID()),
      createdAt: entityMetadata?.createdAt ?? new Date(),
      updatedAt: entityMetadata?.updatedAt ?? new Date(),
      createdBy: entityMetadata?.createdBy ?? attributes.tenantId,
      updatedBy: entityMetadata?.updatedBy ?? attributes.tenantId,
      isDeleted: entityMetadata?.isDeleted ?? false,
    };

    return new WarehouseIncident(attributes, metadata);
  }

  markAsSynced(principal: UUID): void {
    this.attributes.syncedToIncidentSvc = true;
    this.attributes.syncedAt = new Date();
    this.touch(principal);
  }

  get isSynced(): boolean {
    return this.attributes.syncedToIncidentSvc;
  }
}
