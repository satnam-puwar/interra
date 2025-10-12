export interface IncidentEvent {
  eventType?: 'create' | 'update' | 'reindex';
  tenantId: string;
  incidentId?: string;
  name: string;
  description?: string;
  location: { lat: number; lng: number };
  radiusMeters: number;
  status?: string;
  incidentCreationTimestamp?: number;
  endedAt?: string;
  metadata?: Record<string, unknown>;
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
  eventType?: 'upsert' | 'reindex';
  tenantId: string;
  loiId: string;
  userId: string;
  name: string;
  description?: string;
  location: { lat: number; lng: number };
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: number;
  metadata?: Record<string, unknown>;
}
