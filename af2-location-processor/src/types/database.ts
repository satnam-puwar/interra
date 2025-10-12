export type IncidentStatus = 'active' | 'inactive' | 'resolved';

export interface Incident {
  incidentId: string;
  tenantId: string;
  name: string;
  description?: string;
  location: string; // PostGIS POINT
  radiusMeters: number;
  status: IncidentStatus;
  incidentCreationTimestamp: Date;
  endedAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocationOfInterest {
  loiId: string;
  userId: string;
  name: string;
  description?: string;
  location: string; // PostGIS POINT
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: Date;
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
