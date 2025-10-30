import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { locationEventSchema } from './schemas/location-event.schema';

describe('LocationEventSchema', () => {
  const C = TypeCompiler.Compile(locationEventSchema);

  it('accepts a valid payload', () => {
    const data = {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.0,
      lon: -70.0,
      proximityKm: 5,
      timestamp: 1697000000000,
      metadata: { k: 'v' },
    };
    expect(C.Check(data)).toBe(true);
  });

  it('rejects invalid coordinates and userId', () => {
    const bad = {
      userId: 'not-a-uuid',
      lat: 100,
      lon: -200,
    };
    expect(C.Check(bad)).toBe(false);
  });
});
