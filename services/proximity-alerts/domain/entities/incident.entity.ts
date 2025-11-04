import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { CreateIncidentPayload, UpdateIncidentPayload } from '../interfaces/incident-service';

export interface IncidentAttributes {
  tenantId: UUID;
  name: string;
  description?: string | null | undefined;
  location: string;
  radiusMeters: number;
  status: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp: Date;
  endedAt?: Date | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
}

export class Incident extends Entity<IncidentAttributes> {
  // Keep the previous external API via getters
  get incidentId(): UUID {
    return this.id;
  }

  get tenantId(): UUID {
    return this.attributes.tenantId;
  }

  get name(): string {
    return this.attributes.name;
  }

  get description(): string | undefined {
    // normalize to undefined for consumers
    return this.attributes.description ?? undefined;
  }

  get location(): string {
    return this.attributes.location;
  }

  get radiusMeters(): number {
    return this.attributes.radiusMeters;
  }

  get status(): 'active' | 'inactive' | 'resolved' {
    return this.attributes.status;
  }

  get incidentCreationTimestamp(): Date {
    return this.attributes.incidentCreationTimestamp;
  }

  get endedAt(): Date | undefined {
    return this.attributes.endedAt ?? undefined;
  }

  get metadata(): Record<string, unknown> | undefined {
    return this.attributes.metadata ?? undefined;
  }

  /**
   * Create a new Incident entity from repository data
   */
  static fromRepository(data: {
    incidentId: UUID;
    tenantId: UUID;
    name: string;
    description?: string | undefined;
    location: string;
    radiusMeters: number;
    status: 'active' | 'inactive' | 'resolved';
    incidentCreationTimestamp: Date;
    endedAt?: Date | undefined;
    metadata?: Record<string, unknown> | undefined;
    createdAt: Date;
    updatedAt: Date;
  }): Incident {
    const attributes: IncidentAttributes = {
      tenantId: data.tenantId,
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      status: data.status,
      incidentCreationTimestamp: data.incidentCreationTimestamp,
      endedAt: data.endedAt ?? undefined,
      metadata: data.metadata ?? undefined,
    };

    const metadata: EntityMetadata = {
      id: data.incidentId,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      // This service does not yet persist createdBy/updatedBy; use tenantId as actor for now.
      createdBy: data.tenantId,
      updatedBy: data.tenantId,
    };

    return new Incident(attributes, metadata);
  }

  /**
   * Validate incident field values
   * @private
   */
  private static validateFields(name: string, radiusMeters: number, location: string): void {
    if (name.trim().length === 0) {
      throw new BadValueError('Incident name cannot be empty');
    }

    if (radiusMeters <= 0) {
      throw new BadValueError('Radius must be greater than 0');
    }

    if (!location || location.trim().length === 0) {
      throw new BadValueError('Incident location is required and cannot be empty');
    }

    // Basic WKT validation: should start with POINT( or SRID=
    const trimmed = location.trim();
    if (!trimmed.toUpperCase().startsWith('POINT(') && !trimmed.toUpperCase().startsWith('SRID=')) {
      throw new BadValueError('Invalid location format. Expected WKT POINT or PostGIS format');
    }
  }

  /**
   * Create a new Incident from creation payload
   */
  static create(payload: CreateIncidentPayload, createdAt: Date = new Date()): Incident {
    if (
      payload.location === null ||
      payload.location === undefined ||
      payload.location.trim().length === 0
    ) {
      throw new BadValueError('Incident location is required');
    }

    const name = payload.name.trim();
    const location = payload.location.trim();
    const { radiusMeters } = payload;

    // Validation
    Incident.validateFields(name, radiusMeters, location);

    const attributes: IncidentAttributes = {
      tenantId: payload.tenantId,
      name,
      description: payload.description ?? undefined,
      location,
      radiusMeters,
      status: payload.status,
      incidentCreationTimestamp: payload.incidentCreationTimestamp ?? createdAt,
      endedAt: payload.endedAt ?? undefined,
      metadata: payload.metadata ?? undefined,
    };

    const metadata: EntityMetadata = {
      createdAt,
      updatedAt: new Date(),
      // Until we have real actor context, use tenantId as actor.
      createdBy: payload.tenantId,
      updatedBy: payload.tenantId,
    };

    return new Incident(attributes, metadata);
  }

  /**
   * Check if the incident is currently active
   */
  isActive(): boolean {
    if (this.status !== 'active') return false;
    if (this.endedAt == null) return true;
    return this.endedAt > new Date();
  }

  /**
   * Check if a point (distance in meters) is within the incident's effective radius
   */
  isWithinEffectiveRadius(distanceMeters: number): boolean {
    return distanceMeters <= this.radiusMeters;
  }

  /**
   * Create updated version of the incident
   */
  update(payload: UpdateIncidentPayload, actorId?: UUID): this {
    // Merge payload with existing values
    const name = payload.name !== undefined ? payload.name.trim() : this.name;

    // Three-state semantics for location: undefined = keep existing, null = reject (invalid), string = set new
    let { location } = this;
    if (payload.location !== undefined) {
      if (payload.location === null) {
        throw new BadValueError('Cannot set incident location to null. Location is required.');
      }
      location = payload.location.trim();
    }

    const radiusMeters = payload.radiusMeters ?? this.radiusMeters;

    // Validate updated fields (validate the final merged values)
    Incident.validateFields(name, radiusMeters, location);

    // Apply changes
    // Enforce immutability of tenantId for existing incidents.
    // If tenant reassignment is ever needed, implement as a dedicated operation with
    // authorization, audit logging, and referential integrity handling.
    if (payload.tenantId !== undefined) {
      throw new BadValueError(
        'Cannot change tenantId of an existing incident. Use a dedicated reassignment operation.',
      );
    }
    this.attributes.name = name;
    this.attributes.location = location;
    this.attributes.radiusMeters = radiusMeters;
    if (payload.status !== undefined) this.attributes.status = payload.status;
    if (payload.incidentCreationTimestamp !== undefined)
      this.attributes.incidentCreationTimestamp = payload.incidentCreationTimestamp;

    if ('description' in payload) {
      this.attributes.description = payload.description ?? undefined;
    }
    if ('endedAt' in payload) {
      this.attributes.endedAt = payload.endedAt ?? undefined;
    }
    if ('metadata' in payload) {
      this.attributes.metadata = payload.metadata ?? undefined;
    }

    // Touch metadata
    this.touch(actorId ?? this.attributes.tenantId);
    return this;
  }

  /**
   * Mark incident as resolved
   */
  resolve(actorId?: UUID): this {
    return this.update({ status: 'resolved', endedAt: new Date() }, actorId);
  }

  /**
   * Deactivate the incident
   */
  deactivate(actorId?: UUID): this {
    return this.update({ status: 'inactive', endedAt: new Date() }, actorId);
  }

  /**
   * Reactivate the incident
   */
  reactivate(actorId?: UUID): this {
    return this.update({ status: 'active', endedAt: null }, actorId);
  }

  /**
   * Convert to plain object (for serialization)
   */
  toPlainObject(): {
    incidentId: UUID;
    tenantId: UUID;
    name: string;
    description?: string | undefined;
    location: string;
    radiusMeters: number;
    status: 'active' | 'inactive' | 'resolved';
    incidentCreationTimestamp: Date;
    endedAt?: Date | undefined;
    metadata?: Record<string, unknown> | undefined;
    createdAt: Date;
    updatedAt: Date;
  } {
    return {
      incidentId: this.incidentId,
      tenantId: this.tenantId,
      name: this.name,
      description: this.description,
      location: this.location,
      radiusMeters: this.radiusMeters,
      status: this.status,
      incidentCreationTimestamp: this.incidentCreationTimestamp,
      endedAt: this.endedAt,
      metadata: this.metadata,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
