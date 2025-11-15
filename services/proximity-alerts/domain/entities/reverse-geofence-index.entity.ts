import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';

/**
 * Reverse Geofence Index entity
 * Represents a precomputed relationship between an incident and a user's location of interest
 * This is a denormalized data structure for fast proximity lookups
 */
export interface ReverseGeofenceIndexAttributes {
  incidentId: UUID;
  loiId: UUID;
  userId: UUID;
  distanceMeters: number;
  incidentCreationTimestamp?: Date | undefined;
}

export class ReverseGeofenceIndex extends Entity<ReverseGeofenceIndexAttributes> {
  constructor(attributes: ReverseGeofenceIndexAttributes, metadata: EntityMetadata) {
    if (attributes.distanceMeters < 0) {
      throw new BadValueError('distanceMeters cannot be negative');
    }
    super(attributes, metadata);
  }

  get incidentId(): UUID {
    return this.attributes.incidentId;
  }

  get loiId(): UUID {
    return this.attributes.loiId;
  }

  get userId(): UUID {
    return this.attributes.userId;
  }

  get distanceMeters(): number {
    return this.attributes.distanceMeters;
  }

  get incidentCreationTimestamp(): Date | undefined {
    return this.attributes.incidentCreationTimestamp ?? undefined;
  }

  /**
   * Convert to plain object for API responses or persistence
   */
  toPlainObject(): {
    incidentId: string;
    loiId: string;
    userId: string;
    distanceMeters: number;
    incidentCreationTimestamp?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
  } {
    return {
      incidentId: this.incidentId.attributes.value,
      loiId: this.loiId.attributes.value,
      userId: this.userId.attributes.value,
      distanceMeters: this.distanceMeters,
      incidentCreationTimestamp: this.incidentCreationTimestamp,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
