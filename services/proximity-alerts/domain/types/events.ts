/**
 * Event interfaces for Event Hub messages.
 * 
 * NOTE: IDs are strings at the event boundary (from Event Hub).
 * They are converted to UUID objects internally by the processing layer.
 */

/** Event for incident creation/update from external services */
export interface IncidentEvent {
  incidentId?: string; // String UUID at boundary, converted to UUID internally
  tenantId: string; // String UUID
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

/** Event for user location updates from tracking services */
export interface LocationEvent {
  userId: string; // String UUID at boundary, converted to UUID internally via createUUIDFromEventData()
  lat: number;
  lon: number;
  proximityKm?: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

/** Event for location of interest (LOI) updates */
export interface LoiUpdateEvent {
  loiId: string; // String UUID at boundary
  userId: string; // String UUID at boundary
  lat: number;
  lon: number;
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: string;
  eventType?: 'upsert' | 'reindex';
}

export type PerimeterNotificationType = 'entry' | 'reminder_inside' | 'exit';

/** Perimeter transition notification data - used internally after processing events */
export interface PerimeterTransition {
  userId: string; // String UUID for notification queuing
  incidentId: string; // String UUID for notification queuing
  transitionType: 'entry' | 'exit' | 'stay_inside' | 'stay_outside';
  shouldNotify: boolean;
  // Optional: present only when a notification will be sent or for explicit transitions
  notificationType?: PerimeterNotificationType | undefined;
  distanceMeters: number;
}
