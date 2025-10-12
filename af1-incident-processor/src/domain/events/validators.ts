import type { IncidentEvent, LocationEvent, LoiUpdateEvent } from '../../types/events.js';

export interface ValidationResult<T> {
  isValid: boolean;
  data?: T;
  errors: string[];
}

export function validateIncidentEvent(data: unknown): ValidationResult<IncidentEvent> {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as any;

  // Required fields validation
  if (!event.tenantId || typeof event.tenantId !== 'string') {
    errors.push('tenantId is required and must be a string');
  }

  if (!event.name || typeof event.name !== 'string') {
    errors.push('name is required and must be a string');
  }

  // Validate location - IncidentEvent uses nested location.lat/lng structure
  if (!event.location || typeof event.location !== 'object' || Array.isArray(event.location)) {
    errors.push('location is required and must be an object');
  } else {
    if (typeof event.location.lat !== 'number' || event.location.lat < -90 || event.location.lat > 90) {
      errors.push('location.lat is required and must be a number between -90 and 90');
    }

    if (typeof event.location.lng !== 'number' || event.location.lng < -180 || event.location.lng > 180) {
      errors.push('location.lng is required and must be a number between -180 and 180');
    }
  }

  if (typeof event.radiusMeters !== 'number' || event.radiusMeters <= 0) {
    errors.push('radiusMeters must be a positive number');
  }

  // Optional fields validation
  if (event.description !== undefined && typeof event.description !== 'string') {
    errors.push('description must be a string if provided');
  }

  if (event.status !== undefined && typeof event.status !== 'string') {
    errors.push('status must be a string if provided');
  }

  if (event.incidentId !== undefined && typeof event.incidentId !== 'string') {
    errors.push('incidentId must be a string if provided');
  }

  if (
    event.incidentCreationTimestamp !== undefined &&
    typeof event.incidentCreationTimestamp !== 'number'
  ) {
    errors.push('incidentCreationTimestamp must be a number if provided');
  }

  if (event.endedAt !== undefined && typeof event.endedAt !== 'string') {
    errors.push('endedAt must be a string if provided');
  }

  if (
    event.metadata !== undefined &&
    (typeof event.metadata !== 'object' || Array.isArray(event.metadata))
  ) {
    errors.push('metadata must be an object if provided');
  }

  // Optional eventType validation
  if (event.eventType !== undefined && !['create', 'update', 'reindex'].includes(event.eventType)) {
    errors.push('eventType must be one of: create, update, reindex');
  }

  // Set default eventType for backward compatibility
  if (!event.eventType) {
    event.eventType = 'create';
  }

  // Normalize the data to match IncidentEvent interface format
  if (errors.length === 0) {
    const normalizedEvent: IncidentEvent = {
      eventType: event.eventType,
      tenantId: event.tenantId,
      name: event.name,
      radiusMeters: event.radiusMeters,
      location: event.location, // IncidentEvent requires nested location format
      ...(event.incidentId !== undefined && { incidentId: event.incidentId }),
      ...(event.description !== undefined && { description: event.description }),
      ...(event.status !== undefined && { status: event.status }),
      ...(event.incidentCreationTimestamp !== undefined && { incidentCreationTimestamp: event.incidentCreationTimestamp }),
      ...(event.endedAt !== undefined && { endedAt: event.endedAt }),
      ...(event.metadata !== undefined && { metadata: event.metadata })
    };

    return { isValid: true, data: normalizedEvent, errors: [] };
  }

  return { isValid: false, errors };
}

export function validateLocationEvent(data: unknown): ValidationResult<LocationEvent> {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as any;

  // Required fields validation
  if (!event.userId || typeof event.userId !== 'string') {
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
    (typeof event.metadata !== 'object' || Array.isArray(event.metadata))
  ) {
    errors.push('metadata must be an object if provided');
  }

  return errors.length === 0
    ? { isValid: true, data: event as LocationEvent, errors: [] }
    : { isValid: false, errors };
}

export function validateLoiUpdateEvent(data: unknown): ValidationResult<LoiUpdateEvent> {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Invalid data format'] };
  }

  const event = data as any;

  // Required fields validation
  if (!event.tenantId || typeof event.tenantId !== 'string') {
    errors.push('tenantId is required and must be a string');
  }

  if (!event.loiId || typeof event.loiId !== 'string') {
    errors.push('loiId is required and must be a string');
  }

  if (!event.userId || typeof event.userId !== 'string') {
    errors.push('userId is required and must be a string');
  }

  if (!event.name || typeof event.name !== 'string') {
    errors.push('name is required and must be a string');
  }

  if (!event.location || typeof event.location !== 'object' || Array.isArray(event.location)) {
    errors.push('location is required and must be an object');
  } else {
    if (typeof event.location.lat !== 'number' || event.location.lat < -90 || event.location.lat > 90) {
      errors.push('location.lat is required and must be a number between -90 and 90');
    }

    if (typeof event.location.lng !== 'number' || event.location.lng < -180 || event.location.lng > 180) {
      errors.push('location.lng is required and must be a number between -180 and 180');
    }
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
    typeof event.incidentCreationTimestamp !== 'number'
  ) {
    errors.push('incidentCreationTimestamp must be a number if provided');
  }

  if (
    event.description !== undefined &&
    typeof event.description !== 'string'
  ) {
    errors.push('description must be a string if provided');
  }

  if (
    event.metadata !== undefined &&
    (typeof event.metadata !== 'object' || Array.isArray(event.metadata))
  ) {
    errors.push('metadata must be an object if provided');
  }

  // Optional eventType validation
  if (event.eventType !== undefined && !['upsert', 'reindex'].includes(event.eventType)) {
    errors.push('eventType must be one of: upsert, reindex');
  }

  // Set default eventType for backward compatibility
  if (!event.eventType) {
    event.eventType = 'upsert';
  }

  return errors.length === 0
    ? { isValid: true, data: event as LoiUpdateEvent, errors: [] }
    : { isValid: false, errors };
}
