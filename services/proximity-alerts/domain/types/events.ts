import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IncidentEvent {
  incidentId?: UUID;
  tenantId: UUID;
  name: string;
  description?: string;
  lat: number;
  lon: number;
  radiusMeters: number;
  status?: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp?: string;
  endedAt?: string;
  metadata?: Record<string, unknown>;
  eventType?: 'create' | 'update' | 'reindex';
}

export interface LocationEvent {
  userId: UUID;
  lat: number;
  lon: number;
  proximityKm?: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

export interface LoiUpdateEvent {
  loiId: UUID;
  userId: UUID;
  lat: number;
  lon: number;
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: string;
  eventType?: 'upsert' | 'reindex';
}

export type PerimeterNotificationType = 'entry' | 'reminder_inside' | 'exit';

export interface PerimeterTransition {
  userId: string;
  incidentId: string;
  transitionType: 'entry' | 'exit' | 'stay_inside' | 'stay_outside';
  shouldNotify: boolean;
  // Optional: present only when a notification will be sent or for explicit transitions
  notificationType?: PerimeterNotificationType | undefined;
  distanceMeters: number;
}
