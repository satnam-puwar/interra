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
  static create(attributes: WildfireMetadataAttributes, createdBy: UUID, updatedBy: UUID): WildfireMetadata {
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

  updateCause(cause: UUID | undefined, actorId: UUID): void {
    if (cause !== undefined) {
      this.attributes.cause = cause;
    } else {
      delete this.attributes.cause;
    }
    this.touch(actorId);
  }

  updateAcresBurned(acresBurned: number | undefined, actorId: UUID): void {
    if (acresBurned !== undefined) {
      this.attributes.acresBurned = acresBurned;
    } else {
      delete this.attributes.acresBurned;
    }
    this.touch(actorId);
  }

  updateFuelType(fuelType: string | undefined, actorId: UUID): void {
    if (fuelType !== undefined) {
      this.attributes.fuelType = fuelType;
    } else {
      delete this.attributes.fuelType;
    }
    this.touch(actorId);
  }

  updateContainmentPercentage(containmentPercentage: number, actorId: UUID): void {
    this.attributes.containmentPercentage = containmentPercentage;
    this.touch(actorId);
  }

  updateExpectedFullContainmentDate(expectedDate: Date | undefined, actorId: UUID): void {
    if (expectedDate !== undefined) {
      this.attributes.expectedFullContainmentDate = expectedDate;
    } else {
      delete this.attributes.expectedFullContainmentDate;
    }
    this.touch(actorId);
  }

  updateControlDate(controlDate: Date | undefined, actorId: UUID): void {
    if (controlDate !== undefined) {
      this.attributes.controlDate = controlDate;
    } else {
      delete this.attributes.controlDate;
    }
    this.touch(actorId);
  }
}
