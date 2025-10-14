export interface Incident {
  incidentId: string;
  tenantId: string;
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
  loiId: string;
  userId: string;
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
  incidentId: string;
  loiId: string;
  userId: string;
  distanceMeters: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IIncidentRepository {
  create(incident: Omit<Incident, 'incidentId' | 'createdAt' | 'updatedAt'>): Promise<Incident>;
  getById(incidentId: string): Promise<Incident | null>;
  getByTenantId(tenantId: string): Promise<Incident[]>;
  getActiveByTenantId(tenantId: string): Promise<Incident[]>;
  update(incidentId: string, updates: Partial<Incident>): Promise<Incident | null>;
  delete(incidentId: string): Promise<boolean>;
}

export interface ILocationOfInterestRepository {
  create(
    loi: Omit<LocationOfInterest, 'loiId' | 'createdAt' | 'updatedAt'>,
  ): Promise<LocationOfInterest>;
  getById(loiId: string): Promise<LocationOfInterest | null>;
  getByUserId(userId: string): Promise<LocationOfInterest[]>;
  getEnabledByUserId(userId: string): Promise<LocationOfInterest[]>;
  update(loiId: string, updates: Partial<LocationOfInterest>): Promise<LocationOfInterest | null>;
  delete(loiId: string): Promise<boolean>;
}

export interface IReverseGeofenceIndexRepository {
  create(rgi: Omit<ReverseGeofenceIndex, 'createdAt' | 'updatedAt'>): Promise<ReverseGeofenceIndex>;
  getByUserId(userId: string): Promise<ReverseGeofenceIndex[]>;
  getByIncidentId(incidentId: string): Promise<ReverseGeofenceIndex[]>;
  getByLoiId(loiId: string): Promise<ReverseGeofenceIndex[]>;
  deleteByIncidentId(incidentId: string): Promise<number>;
  deleteByLoiId(loiId: string): Promise<number>;
  deleteByUserId(userId: string): Promise<number>;
}

export type * from './user-perimeter-state.interface.js';
