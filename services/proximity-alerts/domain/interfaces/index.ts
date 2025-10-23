import type { UUID } from '@intterra/shared-domain/value-objects';

export interface Incident {
  incidentId: UUID;
  tenantId: UUID;
  name: string;
  description?: string | undefined;
  location: string; // PostGIS POINT
  radiusMeters: number;
  status: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp: Date;
  endedAt?: Date | undefined;
  metadata?: Record<string, unknown> | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocationOfInterest {
  loiId: UUID;
  userId: UUID;
  name: string;
  description?: string | undefined;
  location: string; // PostGIS POINT
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: Date | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReverseGeofenceIndex {
  incidentId: UUID;
  loiId: UUID;
  userId: UUID;
  distanceMeters: number;
  // When the related incident was created; may be null if unknown
  incidentCreationTimestamp?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IIncidentRepository {
  create(incident: CreateIncidentPayload): Promise<Incident>;
  getById(incidentId: UUID): Promise<Incident | null>;
  getByTenantId(tenantId: UUID): Promise<Incident[]>;
  getActiveByTenantId(tenantId: UUID): Promise<Incident[]>;
  update(incidentId: UUID, updates: UpdateIncidentPayload): Promise<Incident | null>;
  delete(incidentId: UUID): Promise<boolean>;
  // Query helpers
  findActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
  ): Promise<
    Array<{ incidentId: string; distance: number; incidentCreationTimestamp: Date | null }>
  >;
  findRecentActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
    since: Date,
  ): Promise<
    Array<{ incidentId: string; distance: number; incidentCreationTimestamp: Date | null }>
  >;
}

export interface ILocationOfInterestRepository {
  create(loi: CreateLocationOfInterestPayload): Promise<LocationOfInterest>;
  getById(loiId: UUID): Promise<LocationOfInterest | null>;
  getByUserId(userId: UUID): Promise<LocationOfInterest[]>;
  getEnabledByUserId(userId: UUID): Promise<LocationOfInterest[]>;
  update(loiId: UUID, updates: UpdateLocationOfInterestPayload): Promise<LocationOfInterest | null>;
  delete(loiId: UUID): Promise<boolean>;
  // Spatial helper for reindex
  findEnabledWithinDistanceOfPoint(
    pointWkt: string,
    maxDistanceMeters: number,
  ): Promise<Array<{ loiId: UUID; userId: UUID; radiusMeters: number; distance: number }>>;
}

export interface IReverseGeofenceIndexRepository {
  create(rgi: CreateReverseGeofenceIndexPayload): Promise<ReverseGeofenceIndex>;
  getByUserId(userId: UUID): Promise<ReverseGeofenceIndex[]>;
  getByIncidentId(incidentId: UUID): Promise<ReverseGeofenceIndex[]>;
  getByLoiId(loiId: UUID): Promise<ReverseGeofenceIndex[]>;
  deleteByIncidentId(incidentId: UUID): Promise<number>;
  deleteByLoiId(loiId: UUID): Promise<number>;
  deleteByUserId(userId: UUID): Promise<number>;
  deleteByLoiAndUser(loiId: UUID, userId: UUID): Promise<number>;
  // Query helpers for joins
  getActiveIncidentsForUser(
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; loiId: UUID }>>;
  getIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number }>>;
  replaceForLoiUser(
    loiId: UUID,
    userId: UUID,
    entries: Array<{
      incidentId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void>;
  replaceForIncident(
    incidentId: UUID,
    entries: Array<{
      loiId: UUID;
      userId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void>;
}

export type * from './user-perimeter-state.interface';
export type * from './incident-perimeter.interface';
export type * from './reverse-geofence.interface';
export type * from './rgi-index.interface';
export type * from './incident-rgi-reindex.interface';
export type * from './cosmos.interface';
export type * from './database.interface';
export type * from './event-hub.interface';
export type * from './redis.interface';
export type * from './notification-queue.interface';
export type * from './perimeter-state.interface';
export type * from './loi-update-processor.interface';
export type * from './location-processing-service.interface';
// Payload type aliases to avoid inline Omit<> in signatures
export type CreateIncidentPayload = Omit<
  Incident,
  'incidentId' | 'createdAt' | 'updatedAt' | 'incidentCreationTimestamp' | 'location'
> & {
  location?: string | null;
  incidentCreationTimestamp?: Date;
};

export type CreateLocationOfInterestPayload = Omit<
  LocationOfInterest,
  'loiId' | 'createdAt' | 'updatedAt' | 'location'
> & {
  location?: string | null;
};

export type CreateReverseGeofenceIndexPayload = Omit<
  ReverseGeofenceIndex,
  'createdAt' | 'updatedAt' | 'incidentCreationTimestamp'
> & {
  incidentCreationTimestamp?: Date | null;
};

// Update payloads allow nullable values for explicit clears
export type UpdateIncidentPayload = Partial<
  Omit<
    Incident,
    'incidentId' | 'createdAt' | 'updatedAt' | 'location' | 'description' | 'metadata' | 'endedAt'
  >
> & {
  location?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  endedAt?: Date | null;
};

export type UpdateLocationOfInterestPayload = Partial<
  Omit<
    LocationOfInterest,
    'loiId' | 'createdAt' | 'updatedAt' | 'location' | 'description' | 'incidentCreationTimestamp'
  >
> & {
  location?: string | null;
  description?: string | null;
  incidentCreationTimestamp?: Date | null;
};
