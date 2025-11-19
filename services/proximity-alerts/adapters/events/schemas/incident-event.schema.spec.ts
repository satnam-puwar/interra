import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { FormatRegistry } from '@sinclair/typebox';
import { validate } from 'uuid';
import { incidentEventSchema } from '@adapters/events/schemas/incident-event.schema';

// Register UUID format validator for TypeBox
FormatRegistry.Set('uuid', validate);

describe('IncidentEventSchema', () => {
  const C = TypeCompiler.Compile(incidentEventSchema);

  it('accepts a valid incident event', () => {
    const data = {
      tenantId: '00000000-0000-4000-8000-000000000001',
      name: 'Wildfire',
      lat: 35.0,
      lon: -120.0,
      radiusMeters: 1000,
      status: 'active',
      eventType: 'create',
    };
    expect(C.Check(data)).toBe(true);
  });

  it('rejects invalid radius and status', () => {
    const bad = {
      tenantId: '00000000-0000-4000-8000-000000000001',
      name: 'X',
      lat: 0,
      lon: 0,
      radiusMeters: 0,
      status: 'weird',
      eventType: 'create',
    };
    expect(C.Check(bad)).toBe(false);
  });

  it('accepts optional incidentId when valid UUID', () => {
    const data = {
      incidentId: '00000000-0000-4000-8000-000000000002',
      tenantId: '00000000-0000-4000-8000-000000000001',
      name: 'Test Incident',
      lat: 35.0,
      lon: -120.0,
      radiusMeters: 1000,
      status: 'active',
      eventType: 'create',
    };
    expect(C.Check(data)).toBe(true);
  });

  it('rejects invalid UUIDs', () => {
    // Invalid tenantId
    const badTenantId = {
      tenantId: 'not-a-uuid',
      name: 'Test',
      lat: 35.0,
      lon: -120.0,
      radiusMeters: 1000,
      status: 'active',
      eventType: 'create',
    };
    expect(C.Check(badTenantId)).toBe(false);

    // Invalid incidentId when provided
    const badIncidentId = {
      incidentId: 'not-a-uuid',
      tenantId: '00000000-0000-4000-8000-000000000001',
      name: 'Test',
      lat: 35.0,
      lon: -120.0,
      radiusMeters: 1000,
      status: 'active',
      eventType: 'create',
    };
    expect(C.Check(badIncidentId)).toBe(false);
  });
});
