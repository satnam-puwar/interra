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
   * Create a ReverseGeofenceIndex entity from repository data
   */
  static fromRepository(data: {
    incidentId: UUID;
    loiId: UUID;
    userId: UUID;
    distanceMeters: number;
    incidentCreationTimestamp?: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): ReverseGeofenceIndex {
    if (data.distanceMeters < 0) {
      throw new BadValueError('distanceMeters cannot be negative');
    }

    const attributes: ReverseGeofenceIndexAttributes = {
      incidentId: data.incidentId,
      loiId: data.loiId,
      userId: data.userId,
      distanceMeters: data.distanceMeters,
      incidentCreationTimestamp:
        data.incidentCreationTimestamp === null
          ? undefined
          : (data.incidentCreationTimestamp ?? undefined),
    };

    const metadata: EntityMetadata = {
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      // Use userId as actor placeholder
      createdBy: data.userId,
      updatedBy: data.userId,
    };

    return new ReverseGeofenceIndex(attributes, metadata);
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
