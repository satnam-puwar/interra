/**
 * Type definitions for event data structures
 * Provides proper typing for event payloads and data structures
 */

import { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Event data structure that can contain UUID objects with attributes
 */
export interface EventDataWithAttributes {
  attributes?: {
    value?: string;
  };
}

/**
 * Event data that can be either a string or an object with attributes
 */
export type EventDataValue = string | EventDataWithAttributes;

/**
 * Helper function to safely extract string value from event data
 */
export function extractEventDataValue(data: EventDataValue): string {
  if (typeof data === 'string') {
    return data;
  }

  if (data !== null && typeof data === 'object' && 'attributes' in data) {
    return data.attributes?.value ?? '';
  }

  // For unexpected shapes, return empty string to avoid unsafe stringification
  return '';
}

/**
 * Helper function to safely create UUID from event data
 */
export function createUUIDFromEventData(data: EventDataValue): UUID | null {
  try {
    const value = extractEventDataValue(data);
    if (!value) return null;
    return new UUID(value);
  } catch {
    return null;
  }
}

/**
 * Location event structure
 */
export interface LocationEventData {
  userId: EventDataValue;
  latitude: number;
  longitude: number;
  timestamp?: Date | string;
  accuracy?: number;
  altitude?: number;
  heading?: number;
  speed?: number;
}

/**
 * LOI update event structure
 */
export interface LoiUpdateEventData {
  userId: EventDataValue;
  loiId: EventDataValue;
  enabled: boolean;
  lat: number;
  lon: number;
  radiusMeters: number;
  name?: string;
  description?: string;
}

/**
 * Incident data structure
 */
export interface IncidentEventData {
  incidentId: EventDataValue;
  tenantId?: EventDataValue;
  name: string;
  description?: string;
  location: string; // WKT format
  radiusMeters: number;
  status: string;
  incidentCreationTimestamp?: Date | string;
}

/**
 * Transition data structure
 */
export interface TransitionData {
  incidentId: EventDataValue;
  notificationType: string;
  shouldNotify: boolean;
  distanceMeters?: number;
}

/**
 * Queue item structure for notifications
 */
export interface NotificationQueueItem {
  userId: UUID;
  incidentId: UUID;
  notificationType: string;
}
