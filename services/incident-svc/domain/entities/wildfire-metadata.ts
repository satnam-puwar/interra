import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface WildfireMetadataAttributes {
  tenantId: UUID;
  incidentId: UUID;
  cause?: UUID | undefined;
  acresBurned?: number | undefined;
  fuelType?: string | undefined;
  containmentPercentage: number;
  expectedFullContainmentDate?: Date | undefined;
  controlDate?: Date | undefined;
}

export class WildfireMetadata extends Entity<WildfireMetadataAttributes> {
  static create(
    attributes: WildfireMetadataAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): WildfireMetadata {
    return new WildfireMetadata(attributes, {
      createdBy,
      updatedBy,
    });
  }

  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get cause(): UUID | undefined {
    return this.attributes.cause;
  }

  get acresBurned(): number | undefined {
    return this.attributes.acresBurned;
  }

  get fuelType(): string | undefined {
    return this.attributes.fuelType;
  }

  get containmentPercentage(): number {
    return this.attributes.containmentPercentage;
  }

  get expectedFullContainmentDate(): Date | undefined {
    return this.attributes.expectedFullContainmentDate;
  }

  get controlDate(): Date | undefined {
    return this.attributes.controlDate;
  }
}
