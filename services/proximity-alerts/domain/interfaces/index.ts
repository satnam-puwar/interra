import type { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationJob, NotificationHistory } from '../types/jobs';
import type { CreateIncidentPayload, UpdateIncidentPayload } from './incident-service';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from './location-of-interest-service';
import type { CreateReverseGeofenceIndexPayload } from './reverse-geofence-service';
import type { Incident } from '../entities/incident.entity';
import type { LocationOfInterest } from '../entities/location-of-interest.entity';
import type { ReverseGeofenceIndex } from '../entities/reverse-geofence-index.entity';

// Re-export entity types for convenience
export type { Incident, LocationOfInterest, ReverseGeofenceIndex };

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
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>>;
  findRecentActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
    since: Date,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>>;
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
export type * from './key-value.interface';
export type * from './notification-queue.interface';
export type * from './perimeter-state.interface';
export type * from './loi-update-processor.interface';
export type * from './location-processing-service.interface';
// Service-specific payload interfaces
export type * from './incident-service';
export type * from './location-of-interest-service';
export type * from './reverse-geofence-service';

// Cosmos repositories
export interface INotificationJobRepository {
  create(job: NotificationJob): Promise<void>;
  createIdempotent(job: NotificationJob): Promise<NotificationJob | null>;
  getById(id: string): Promise<NotificationJob | null>;
  getByShard(
    shardId: number,
    status: NotificationJob['status'],
    limit: number,
  ): Promise<NotificationJob[]>;
  updateStatus(
    jobId: string,
    status: NotificationJob['status'],
    errorMessage?: string,
  ): Promise<void>;
  exists(userId: string, incidentId: string): Promise<boolean>;
}

export interface INotificationHistoryRepository {
  create(history: NotificationHistory): Promise<void>;
  get(userId: string, incidentId: string): Promise<NotificationHistory | null>;
  exists(userId: string, incidentId: string): Promise<boolean>;
}
