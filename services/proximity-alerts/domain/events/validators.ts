import { getEnvironment } from '@infrastructure/config/environment';
import type { IncidentEvent, LocationEvent, LoiUpdateEvent } from '@domain/types/events';

export interface ValidationResult<T> {
  isValid: boolean;
  data?: T;
  errors: string[];
}

// Configurable thresholds with sensible defaults and safe parsing
const DEFAULT_MAX_METADATA_BYTES = 8192;
const DEFAULT_MAX_COORD_DECIMALS = 6;
const DEFAULT_MAX_RADIUS_METERS = 10_000_000; // 10,000 km
const DEFAULT_MAX_PROXIMITY_KM = 10_000; // 10,000 km

function parseNonNegativeInt(envVal: string | undefined, fallback: number): number {
  if (envVal == null) return fallback;
  const parsed = Number.parseInt(envVal, 10);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) return fallback;
  return parsed;
}

function parsePositiveFloat(envVal: string | undefined, fallback: number): number {
  if (envVal == null) return fallback;
  const parsed = Number.parseFloat(envVal);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

const MAX_METADATA_BYTES = parseNonNegativeInt(
  String(getEnvironment().eventMetadataMaxBytes),
  DEFAULT_MAX_METADATA_BYTES,
);

// Ensure non-negative integer for coordinate decimals
const MAX_COORD_DECIMALS = parseNonNegativeInt(
  String(getEnvironment().eventCoordinateMaxDecimals),
  DEFAULT_MAX_COORD_DECIMALS,
);

// Ensure finite positive numbers for radius/proximity
const MAX_RADIUS_METERS = parsePositiveFloat(
  String(getEnvironment().eventMaxRadiusMeters),
  DEFAULT_MAX_RADIUS_METERS,
);
const MAX_PROXIMITY_KM = parsePositiveFloat(
  String(getEnvironment().eventMaxProximityKm),
  DEFAULT_MAX_PROXIMITY_KM,
);

function countDecimalPlaces(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const s = String(n);
  const idx = s.indexOf('.');
  if (idx < 0) return 0;
  return s.length - idx - 1;
}

function metadataExceedsLimit(metadata: unknown): boolean {
  try {
    const json = JSON.stringify(metadata);
    if (json == null) return false;
    // Use TextEncoder for byte length in UTF-8

    const size = new TextEncoder().encode(json).length;
    return size > MAX_METADATA_BYTES;
  } catch {
    // If stringify fails, treat as invalid object elsewhere; not a size concern here
    return false;
  }
}

export function validateIncidentEvent(data: unknown): ValidationResult<IncidentEvent> {
  const errors: string[] = [];

  if (data == null || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as Partial<Record<string, unknown>>;

  // Required fields validation
  if (event.tenantId == null || typeof event.tenantId !== 'string') {
    errors.push('tenantId is required and must be a string');
  }

  if (typeof event.lat !== 'number' || event.lat < -90 || event.lat > 90) {
    errors.push('Valid latitude (-90 to 90) is required');
  }

  if (typeof event.lon !== 'number' || event.lon < -180 || event.lon > 180) {
    errors.push('Valid longitude (-180 to 180) is required');
  }

  if (typeof event.radiusMeters !== 'number' || event.radiusMeters <= 0) {
    errors.push('radiusMeters must be a positive number');
  }

  // Reject coordinates at (0,0)
  if (typeof event.lat === 'number' && typeof event.lon === 'number') {
    if (event.lat === 0 && event.lon === 0) {
      errors.push('Coordinates (0, 0) are not allowed');
    }
  }

  // Enforce decimal precision limits
  if (typeof event.lat === 'number' && countDecimalPlaces(event.lat) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }
  if (typeof event.lon === 'number' && countDecimalPlaces(event.lon) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }

  // Enforce upper bound on radius
  if (typeof event.radiusMeters === 'number' && event.radiusMeters > MAX_RADIUS_METERS) {
    errors.push('radiusMeters/proximityKm exceeds maximum allowed value');
  }

  if (event.name == null || typeof event.name !== 'string') {
    errors.push('name is required and must be a string');
  }

  // Optional fields validation
  if (event.description !== undefined && typeof event.description !== 'string') {
    errors.push('description must be a string if provided');
  }

  if (event.status !== undefined && typeof event.status !== 'string') {
    errors.push('status must be a string if provided');
  }

  // Validate status against allowed values
  if (
    event.status !== undefined &&
    (typeof event.status !== 'string' || !['active', 'inactive', 'resolved'].includes(event.status))
  ) {
    errors.push('status must be one of: active, inactive, resolved');
  }

  if (event.incidentId !== undefined && typeof event.incidentId !== 'string') {
    errors.push('incidentId must be a string if provided');
  }

  if (
    event.incidentCreationTimestamp !== undefined &&
    typeof event.incidentCreationTimestamp !== 'string'
  ) {
    errors.push('incidentCreationTimestamp must be a string if provided');
  }

  if (event.endedAt !== undefined && typeof event.endedAt !== 'string') {
    errors.push('endedAt must be a string if provided');
  }

  if (
    event.metadata !== undefined &&
    (event.metadata === null || typeof event.metadata !== 'object' || Array.isArray(event.metadata))
  ) {
    errors.push('metadata must be an object if provided');
  }

  if (event.metadata !== undefined && !Array.isArray(event.metadata) && event.metadata !== null) {
    if (metadataExceedsLimit(event.metadata)) {
      errors.push('metadata exceeds maximum size');
    }
  }

  // Optional eventType validation
  if (
    event.eventType !== undefined &&
    (typeof event.eventType !== 'string' ||
      !['create', 'update', 'reindex'].includes(event.eventType))
  ) {
    errors.push('eventType must be one of: create, update, reindex');
  }

  // Set default eventType for backward compatibility
  if (event.eventType == null) {
    (event as Record<string, unknown>).eventType = 'create';
  }

  return errors.length === 0
    ? { isValid: true, data: event as unknown as IncidentEvent, errors: [] }
    : { isValid: false, errors };
}

export function validateLocationEvent(data: unknown): ValidationResult<LocationEvent> {
  const errors: string[] = [];

  if (data == null || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as Partial<Record<string, unknown>>;

  // Required fields validation
  if (event.userId == null || typeof event.userId !== 'string') {
    errors.push('userId is required and must be a string');
  }

  if (typeof event.lat !== 'number' || event.lat < -90 || event.lat > 90) {
    errors.push('Valid latitude (-90 to 90) is required');
  }

  if (typeof event.lon !== 'number' || event.lon < -180 || event.lon > 180) {
    errors.push('Valid longitude (-180 to 180) is required');
  }

  // Reject coordinates at (0,0)
  if (typeof event.lat === 'number' && typeof event.lon === 'number') {
    if (event.lat === 0 && event.lon === 0) {
      errors.push('Coordinates (0, 0) are not allowed');
    }
  }

  // Optional fields validation
  if (
    event.proximityKm !== undefined &&
    (typeof event.proximityKm !== 'number' || event.proximityKm <= 0)
  ) {
    errors.push('proximityKm must be a positive number if provided');
  }

  // Enforce coordinate precision
  if (typeof event.lat === 'number' && countDecimalPlaces(event.lat) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }
  if (typeof event.lon === 'number' && countDecimalPlaces(event.lon) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }

  // Enforce proximity upper bound
  if (typeof event.proximityKm === 'number' && event.proximityKm > MAX_PROXIMITY_KM) {
    errors.push('radiusMeters/proximityKm exceeds maximum allowed value');
  }

  if (event.timestamp !== undefined && typeof event.timestamp !== 'number') {
    errors.push('timestamp must be a number if provided');
  }

  if (
    event.metadata !== undefined &&
    (event.metadata === null || typeof event.metadata !== 'object' || Array.isArray(event.metadata))
  ) {
    errors.push('metadata must be an object if provided');
  }

  if (event.metadata !== undefined && !Array.isArray(event.metadata) && event.metadata !== null) {
    if (metadataExceedsLimit(event.metadata)) {
      errors.push('metadata exceeds maximum size');
    }
  }

  return errors.length === 0
    ? { isValid: true, data: event as unknown as LocationEvent, errors: [] }
    : { isValid: false, errors };
}

export function validateLoiUpdateEvent(data: unknown): ValidationResult<LoiUpdateEvent> {
  const errors: string[] = [];

  if (data == null || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as Partial<Record<string, unknown>>;

  // Required fields validation
  if (event.loiId == null || typeof event.loiId !== 'string') {
    errors.push('loiId is required and must be a string');
  }

  if (event.userId == null || typeof event.userId !== 'string') {
    errors.push('userId is required and must be a string');
  }

  if (typeof event.lat !== 'number' || event.lat < -90 || event.lat > 90) {
    errors.push('Valid latitude (-90 to 90) is required');
  }

  if (typeof event.lon !== 'number' || event.lon < -180 || event.lon > 180) {
    errors.push('Valid longitude (-180 to 180) is required');
  }

  if (typeof event.radiusMeters !== 'number' || event.radiusMeters <= 0) {
    errors.push('radiusMeters must be a positive number');
  }

  // Reject coordinates at (0,0)
  if (typeof event.lat === 'number' && typeof event.lon === 'number') {
    if (event.lat === 0 && event.lon === 0) {
      errors.push('Coordinates (0, 0) are not allowed');
    }
  }

  // Enforce coordinate precision
  if (typeof event.lat === 'number' && countDecimalPlaces(event.lat) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }
  if (typeof event.lon === 'number' && countDecimalPlaces(event.lon) > MAX_COORD_DECIMALS) {
    errors.push('coordinate precision exceeds limit');
  }

  // Enforce radius upper bound
  if (typeof event.radiusMeters === 'number' && event.radiusMeters > MAX_RADIUS_METERS) {
    errors.push('radiusMeters/proximityKm exceeds maximum allowed value');
  }

  if (typeof event.enabled !== 'boolean') {
    errors.push('enabled must be a boolean');
  }

  // Optional fields validation
  if (
    event.incidentCreationTimestamp !== undefined &&
    typeof event.incidentCreationTimestamp !== 'string'
  ) {
    errors.push('incidentCreationTimestamp must be a string if provided');
  }

  // Optional eventType validation
  if (
    event.eventType !== undefined &&
    (typeof event.eventType !== 'string' || !['upsert', 'reindex'].includes(event.eventType))
  ) {
    errors.push('eventType must be one of: upsert, reindex');
  }

  // Set default eventType for backward compatibility
  if (event.eventType == null) {
    (event as Record<string, unknown>).eventType = 'upsert';
  }

  return errors.length === 0
    ? { isValid: true, data: event as unknown as LoiUpdateEvent, errors: [] }
    : { isValid: false, errors };
}
