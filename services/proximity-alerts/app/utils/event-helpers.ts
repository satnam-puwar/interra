/**
 * Helper functions for processing event data
 * Handles conversion between string IDs (from event boundaries) and UUID objects (internal)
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
 * Used to handle both plain string IDs and UUID objects from different event sources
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
 * Returns null if the data is not a valid UUID string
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

