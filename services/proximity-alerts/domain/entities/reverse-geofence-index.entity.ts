import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

/**
 * Reverse Geofence Index entity
 * Represents a precomputed relationship between an incident and a user's location of interest
 * This is a denormalized data structure for fast proximity lookups
 */
export class ReverseGeofenceIndex {
  public readonly incidentId: UUID;
  public readonly loiId: UUID;
  public readonly userId: UUID;
  public readonly distanceMeters: number;
  public readonly incidentCreationTimestamp: Date | null;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(
    incidentId: UUID,
    loiId: UUID,
    userId: UUID,
    distanceMeters: number,
    createdAt: Date,
    updatedAt: Date,
    incidentCreationTimestamp?: Date | null,
  ) {
    this.incidentId = incidentId;
    this.loiId = loiId;
    this.userId = userId;
    if (distanceMeters < 0) {
      throw new BadValueError('distanceMeters cannot be negative');
    }
    this.distanceMeters = distanceMeters;
    this.incidentCreationTimestamp = incidentCreationTimestamp ?? null;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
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
    return new ReverseGeofenceIndex(
      data.incidentId,
      data.loiId,
      data.userId,
      data.distanceMeters,
      data.createdAt,
      data.updatedAt,
      data.incidentCreationTimestamp ?? null,
    );
  }

  /**
   * Convert to plain object for API responses or persistence
   */
  toPlainObject(): {
    incidentId: string;
    loiId: string;
    userId: string;
    distanceMeters: number;
    incidentCreationTimestamp: Date | null;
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
