import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '../interfaces/location-of-interest-service';

export class LocationOfInterest {
  public readonly loiId: UUID;
  public readonly userId: UUID;
  public readonly name: string;
  public readonly description?: string | undefined;
  public readonly location: string;
  public readonly radiusMeters: number;
  public readonly enabled: boolean;
  public readonly incidentCreationTimestamp?: Date | undefined;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(
    loiId: UUID,
    userId: UUID,
    name: string,
    location: string,
    radiusMeters: number,
    enabled: boolean,
    createdAt: Date,
    updatedAt: Date,
    description?: string,
    incidentCreationTimestamp?: Date,
  ) {
    this.loiId = loiId;
    this.userId = userId;
    this.name = name;
    this.description = description;
    this.location = location;
    this.radiusMeters = radiusMeters;
    this.enabled = enabled;
    this.incidentCreationTimestamp = incidentCreationTimestamp;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  /**
   * Create a LocationOfInterest entity from repository data
   */
  static fromRepository(data: {
    loiId: UUID;
    userId: UUID;
    name: string;
    description?: string | undefined;
    location: string;
    radiusMeters: number;
    enabled: boolean;
    incidentCreationTimestamp?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
  }): LocationOfInterest {
    return new LocationOfInterest(
      data.loiId,
      data.userId,
      data.name,
      data.location,
      data.radiusMeters,
      data.enabled,
      data.createdAt,
      data.updatedAt,
      data.description,
      data.incidentCreationTimestamp,
    );
  }

  /**
   * Create a new LocationOfInterest from creation payload
   */
  static create(payload: CreateLocationOfInterestPayload, createdAt?: Date): LocationOfInterest {
    const now = createdAt ?? new Date();
    const loiId = new UUID();

    // Validation
    if (payload.name.trim().length === 0) {
      throw new BadValueError('Location of interest name cannot be empty');
    }

    if (payload.radiusMeters <= 0) {
      throw new BadValueError('Radius must be greater than 0');
    }

    // Location is required and must be valid
    if (
      payload.location === null ||
      payload.location === undefined ||
      payload.location.trim().length === 0
    ) {
      throw new BadValueError('Location of interest location is required and cannot be empty');
    }

    const location = payload.location.trim();
    // Basic WKT validation: should start with POINT( or SRID=
    if (
      !location.toUpperCase().startsWith('POINT(') &&
      !location.toUpperCase().startsWith('SRID=')
    ) {
      throw new BadValueError('Invalid location format. Expected WKT POINT or PostGIS format');
    }

    return new LocationOfInterest(
      loiId,
      payload.userId,
      payload.name.trim(),
      location,
      payload.radiusMeters,
      payload.enabled,
      now,
      now,
      payload.description ?? undefined,
      payload.incidentCreationTimestamp ?? undefined,
    );
  }

  /**
   * Check if the LOI is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Check if a point (distance in meters) is within the LOI's effective radius
   */
  isWithinEffectiveRadius(distanceMeters: number): boolean {
    return distanceMeters <= this.radiusMeters;
  }

  /**
   * Create updated version of the LOI
   */
  update(payload: UpdateLocationOfInterestPayload): LocationOfInterest {
    const now = new Date();

    // Validate provided fields similar to create()
    if (payload.name !== undefined) {
      const trimmed = payload.name.trim();
      if (trimmed.length === 0) {
        throw new BadValueError('Location of interest name cannot be empty');
      }
    }

    if (payload.radiusMeters !== undefined) {
      if (typeof payload.radiusMeters !== 'number' || payload.radiusMeters <= 0) {
        throw new BadValueError('Radius must be greater than 0');
      }
    }

    // Three-state semantics: undefined = keep existing, null = clear, value = set
    const description =
      payload.description === undefined ? this.description : (payload.description ?? undefined);
    const incidentCreationTimestamp =
      payload.incidentCreationTimestamp === undefined
        ? this.incidentCreationTimestamp
        : (payload.incidentCreationTimestamp ?? undefined);

    return new LocationOfInterest(
      this.loiId,
      payload.userId ?? this.userId,
      payload.name !== undefined ? payload.name.trim() : this.name,
      payload.location ?? this.location,
      payload.radiusMeters ?? this.radiusMeters,
      payload.enabled ?? this.enabled,
      this.createdAt,
      now,
      description,
      incidentCreationTimestamp,
    );
  }

  /**
   * Enable the LOI
   */
  enable(): LocationOfInterest {
    return this.update({ enabled: true });
  }

  /**
   * Disable the LOI
   */
  disable(): LocationOfInterest {
    return this.update({ enabled: false });
  }

  /**
   * Convert to plain object (for serialization)
   */
  toPlainObject(): {
    loiId: string;
    userId: string;
    name: string;
    description?: string | undefined;
    location: string;
    radiusMeters: number;
    enabled: boolean;
    incidentCreationTimestamp?: Date | undefined;
    createdAt: Date;
    updatedAt: Date;
  } {
    return {
      loiId: this.loiId.attributes.value,
      userId: this.userId.attributes.value,
      name: this.name,
      description: this.description,
      location: this.location,
      radiusMeters: this.radiusMeters,
      enabled: this.enabled,
      incidentCreationTimestamp: this.incidentCreationTimestamp,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
