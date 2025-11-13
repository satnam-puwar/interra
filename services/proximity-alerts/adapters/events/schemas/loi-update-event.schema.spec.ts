import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { FormatRegistry } from '@sinclair/typebox';
import { validate } from 'uuid';
import { loiUpdateEventSchema } from '@adapters/events/schemas/loi-update-event.schema';

// Register UUID format validator for TypeBox
FormatRegistry.Set('uuid', validate);

describe('LoiUpdateEventSchema', () => {
  const C = TypeCompiler.Compile(loiUpdateEventSchema);

  it('accepts a valid LOI update event', () => {
    const data = {
      loiId: '00000000-0000-4000-8000-000000000001',
      userId: '00000000-0000-4000-8000-000000000002',
      lat: 40,
      lon: -70,
      radiusMeters: 50,
      enabled: true,
      eventType: 'upsert',
    };
    expect(C.Check(data)).toBe(true);
  });

  it('rejects invalid enabled and radius', () => {
    const bad = {
      loiId: '00000000-0000-4000-8000-000000000001',
      userId: '00000000-0000-4000-8000-000000000002',
      lat: 0,
      lon: 0,
      radiusMeters: 0,
      enabled: 'yes',
    } as unknown;
    expect(C.Check(bad)).toBe(false);
  });

  it('rejects invalid UUIDs', () => {
    // Invalid loiId
    const badLoiId = {
      loiId: 'not-a-uuid',
      userId: '00000000-0000-4000-8000-000000000002',
      lat: 40,
      lon: -70,
      radiusMeters: 50,
      enabled: true,
    };
    expect(C.Check(badLoiId)).toBe(false);

    // Invalid userId
    const badUserId = {
      loiId: '00000000-0000-4000-8000-000000000001',
      userId: 'not-a-uuid',
      lat: 40,
      lon: -70,
      radiusMeters: 50,
      enabled: true,
    };
    expect(C.Check(badUserId)).toBe(false);

    // Both invalid
    const bothBad = {
      loiId: 'not-a-uuid',
      userId: 'also-not-a-uuid',
      lat: 40,
      lon: -70,
      radiusMeters: 50,
      enabled: true,
    };
    expect(C.Check(bothBad)).toBe(false);
  });
});
