import { describe, it, expect } from 'vitest';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { loiUpdateEventSchema } from './schemas/loi-update-event.schema';

describe('LoiUpdateEventSchema', () => {
  const C = TypeCompiler.Compile(loiUpdateEventSchema);

  it('accepts a valid LOI update event', () => {
    const data = {
      loiId: '11111111-1111-1111-1111-111111111111',
      userId: '22222222-2222-2222-2222-222222222222',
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
      loiId: '11111111-1111-1111-1111-111111111111',
      userId: '22222222-2222-2222-2222-222222222222',
      lat: 0,
      lon: 0,
      radiusMeters: 0,
      enabled: 'yes',
    } as unknown;
    expect(C.Check(bad)).toBe(false);
  });
});
