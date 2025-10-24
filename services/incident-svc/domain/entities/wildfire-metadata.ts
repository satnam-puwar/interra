import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface WildfireMetadataAttributes {
  tenantId: UUID;
  incidentId: UUID;
  cause: UUID | null;
  acresBurned: number | null;
  fuelType: string | null;
  containmentPercentage: number;
  expectedFullContainmentDate: Date | null;
}

export class WildfireMetadata extends Entity<WildfireMetadataAttributes> {
  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get cause(): UUID | null {
    return this.attributes.cause;
  }

  get acresBurned(): number | null {
    return this.attributes.acresBurned;
  }

  get fuelType(): string | null {
    return this.attributes.fuelType;
  }

  get containmentPercentage(): number {
    return this.attributes.containmentPercentage;
  }

  get expectedFullContainmentDate(): Date | null {
    return this.attributes.expectedFullContainmentDate;
  }
}
