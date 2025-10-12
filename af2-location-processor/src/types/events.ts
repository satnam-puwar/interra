import { IncidentStatus } from './database';

export interface IncidentEvent {
  incidentId?: string;
  tenantId: string;
  name: string;
  description?: string;
  lat: number;
  lon: number;
  radiusMeters: number;
  status?: IncidentStatus;
  incidentCreationTimestamp?: string;
  endedAt?: string;
  metadata?: Record<string, unknown>;
  eventType?: 'create' | 'update' | 'reindex';
}

export interface LocationEvent {
  userId: string;
  lat: number;
  lon: number;
  proximityKm?: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

export interface LoiUpdateEvent {
  loiId: string;
  userId: string;
  lat: number;
  lon: number;
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: string;
  eventType?: 'upsert' | 'reindex';
}
