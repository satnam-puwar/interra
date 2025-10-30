import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { incidentEventSchema } from './schemas/incident-event.schema';

describe('IncidentEventSchema', () => {
  const C = TypeCompiler.Compile(incidentEventSchema);

  it('accepts a valid incident event', () => {
    const data = {
      tenantId: '11111111-1111-1111-1111-111111111111',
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
      tenantId: '11111111-1111-1111-1111-111111111111',
      name: 'X',
      lat: 0,
      lon: 0,
      radiusMeters: 0,
      status: 'weird',
    };
    expect(C.Check(bad)).toBe(false);
  });
});
