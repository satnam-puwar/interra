import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '../interfaces/location-of-interest-service';

export interface LocationOfInterestAttributes {
  userId: UUID;
  name: string;
  description?: string | null | undefined;
  location: string;
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: Date | null | undefined;
}

export class LocationOfInterest extends Entity<LocationOfInterestAttributes> {
  // Preserve previous API via getters
  get loiId(): UUID {
    return this.id;
  }

  get userId(): UUID {
    return this.attributes.userId;
  }

  get name(): string {
    return this.attributes.name;
  }

  get description(): string | undefined {
    return this.attributes.description ?? undefined;
  }

  get location(): string {
    return this.attributes.location;
  }

  get radiusMeters(): number {
    return this.attributes.radiusMeters;
  }

  get enabled(): boolean {
    return this.attributes.enabled;
  }

  get incidentCreationTimestamp(): Date | undefined {
    return this.attributes.incidentCreationTimestamp ?? undefined;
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
    const attributes: LocationOfInterestAttributes = {
      userId: data.userId,
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      enabled: data.enabled,
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? undefined,
    };
    const metadata: EntityMetadata = {
      id: data.loiId,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      // Use userId as actor until proper actor context is provided
      createdBy: data.userId,
      updatedBy: data.userId,
    };
    return new LocationOfInterest(attributes, metadata);
  }

  /**
   * Create a new LocationOfInterest from creation payload
   */
  static create(payload: CreateLocationOfInterestPayload, createdAt?: Date): LocationOfInterest {
    const now = createdAt ?? new Date();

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

    const attributes: LocationOfInterestAttributes = {
      userId: payload.userId,
      name: payload.name.trim(),
      description: payload.description ?? undefined,
      location,
      radiusMeters: payload.radiusMeters,
      enabled: payload.enabled,
      incidentCreationTimestamp: payload.incidentCreationTimestamp ?? undefined,
    };

    const metadata: EntityMetadata = {
      createdAt: now,
      updatedAt: now,
      createdBy: payload.userId,
      updatedBy: payload.userId,
    };

    return new LocationOfInterest(attributes, metadata);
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
  update(payload: UpdateLocationOfInterestPayload, actorId?: UUID): this {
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

    // Apply changes
    if (payload.userId !== undefined) this.attributes.userId = payload.userId;
    if (payload.name !== undefined) this.attributes.name = payload.name.trim();
    if (payload.location !== undefined) {
      // If explicitly null, keep existing value (no overwrite)
      if (payload.location === null) {
        // no-op
      } else {
        // Trim and validate similar to create()
        const loc = payload.location.trim();
        if (loc.length === 0) {
          throw new BadValueError('Location of interest location is required and cannot be empty');
        }

        // Accept either raw WKT POINT(...) or SRID=####;POINT(...)
        const sridPointRegex = /^SRID=\d+;POINT\(/i;
        if (!loc.toUpperCase().startsWith('POINT(') && !sridPointRegex.test(loc)) {
          throw new BadValueError('Invalid location format. Expected WKT POINT or PostGIS format');
        }

        this.attributes.location = loc;
      }
    }
    if (payload.radiusMeters !== undefined) this.attributes.radiusMeters = payload.radiusMeters;
    if (payload.enabled !== undefined) this.attributes.enabled = payload.enabled;
    if ('description' in payload) this.attributes.description = payload.description ?? undefined;
    if ('incidentCreationTimestamp' in payload)
      this.attributes.incidentCreationTimestamp = payload.incidentCreationTimestamp ?? undefined;

    // Touch metadata
    this.touch(actorId ?? this.attributes.userId);
    return this;
  }

  /**
   * Enable the LOI
   */
  enable(actorId?: UUID): this {
    return this.update({ enabled: true }, actorId);
  }

  /**
   * Disable the LOI
   */
  disable(actorId?: UUID): this {
    return this.update({ enabled: false }, actorId);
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
