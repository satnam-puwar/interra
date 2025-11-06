import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { FormatRegistry } from '@sinclair/typebox';
import { validate } from 'uuid';
import { locationEventSchema } from '@adapters/events/schemas/location-event.schema';

// Register UUID format validator for TypeBox
FormatRegistry.Set('uuid', validate);

describe('LocationEventSchema', () => {
  const C = TypeCompiler.Compile(locationEventSchema);

  it('accepts a valid payload', () => {
    const data = {
      userId: '00000000-0000-4000-8000-000000000000',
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
