import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { CreateIncidentPayload, UpdateIncidentPayload } from '../interfaces/incident-service';

export class Incident {
  public readonly incidentId: UUID;
  public readonly tenantId: UUID;
  public readonly name: string;
  public readonly description?: string | undefined;
  public readonly location: string;
  public readonly radiusMeters: number;
  public readonly status: 'active' | 'inactive' | 'resolved';
  public readonly incidentCreationTimestamp: Date;
  public readonly endedAt?: Date | undefined;
  public readonly metadata?: Record<string, unknown> | undefined;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(
    incidentId: UUID,
    tenantId: UUID,
    name: string,
    location: string,
    radiusMeters: number,
    status: 'active' | 'inactive' | 'resolved',
    incidentCreationTimestamp: Date,
    createdAt: Date,
    updatedAt: Date,
    description?: string,
    endedAt?: Date,
    metadata?: Record<string, unknown>,
  ) {
    this.incidentId = incidentId;
    this.tenantId = tenantId;
    this.name = name;
    this.description = description;
    this.location = location;
    this.radiusMeters = radiusMeters;
    this.status = status;
    this.incidentCreationTimestamp = incidentCreationTimestamp;
    this.endedAt = endedAt;
    this.metadata = metadata;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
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
    return new Incident(
      data.incidentId,
      data.tenantId,
      data.name,
      data.location,
      data.radiusMeters,
      data.status,
      data.incidentCreationTimestamp,
      data.createdAt,
      data.updatedAt,
      data.description,
      data.endedAt,
      data.metadata,
    );
  }

  /**
   * Create a new Incident from creation payload
   */
  static create(payload: CreateIncidentPayload, createdAt: Date = new Date()): Incident {
    const now = new Date();
    const incidentId = new UUID();

    // Validation
    if (payload.name.trim().length === 0) {
      throw new BadValueError('Incident name cannot be empty');
    }

    if (payload.radiusMeters <= 0) {
      throw new BadValueError('Radius must be greater than 0');
    }

    return new Incident(
      incidentId,
      payload.tenantId,
      payload.name.trim(),
      payload.location ?? 'POINT(0 0)',
      payload.radiusMeters,
      payload.status,
      payload.incidentCreationTimestamp ?? createdAt,
      createdAt,
      now,
      payload.description !== null ? payload.description : undefined,
      payload.endedAt ?? undefined,
      payload.metadata ?? undefined,
    );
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
  update(payload: UpdateIncidentPayload): Incident {
    const now = new Date();

    return new Incident(
      this.incidentId,
      payload.tenantId ?? this.tenantId,
      payload.name ?? this.name,
      payload.location ?? this.location,
      payload.radiusMeters ?? this.radiusMeters,
      payload.status ?? this.status,
      payload.incidentCreationTimestamp ?? this.incidentCreationTimestamp,
      this.createdAt,
      now,
      payload.description ?? this.description,
      // Allow explicitly setting endedAt to null to clear it during reactivation
      'endedAt' in payload
        ? payload.endedAt === null
          ? undefined
          : payload.endedAt
        : this.endedAt,
      payload.metadata ?? this.metadata,
    );
  }

  /**
   * Mark incident as resolved
   */
  resolve(): Incident {
    return this.update({ status: 'resolved', endedAt: new Date() });
  }

  /**
   * Deactivate the incident
   */
  deactivate(): Incident {
    return this.update({ status: 'inactive', endedAt: new Date() });
  }

  /**
   * Reactivate the incident
   */
  reactivate(): Incident {
    return this.update({ status: 'active', endedAt: null });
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
