import type { IncidentEvent, LocationEvent, LoiUpdateEvent } from '../types/events.js';

export interface ValidationResult<T> {
  isValid: boolean;
  data?: T;
  errors: string[];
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

  // Optional fields validation
  if (
    event.proximityKm !== undefined &&
    (typeof event.proximityKm !== 'number' || event.proximityKm <= 0)
  ) {
    errors.push('proximityKm must be a positive number if provided');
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
