import { describe, it, expect } from 'vitest';
import {
  mapAppTokenPayloadToPrincipal,
  DEFAULT_PRINCIPAL,
  DEFAULT_UUID,
} from './map-app-token-payload-to-principal';
import { UnauthorizedError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('mapAppTokenPayloadToPrincipal', () => {
  it('returns DEFAULT_PRINCIPAL if user is undefined', () => {
    expect(mapAppTokenPayloadToPrincipal(undefined)).toEqual(DEFAULT_PRINCIPAL);
  });

  it('returns DEFAULT_PRINCIPAL if user is null', () => {
    expect(mapAppTokenPayloadToPrincipal(null as any)).toEqual(DEFAULT_PRINCIPAL);
  });

  it('throws UnauthorizedError if userId is missing', () => {
    const payload = { tenantId: DEFAULT_UUID, userId: undefined } as any;
    expect(() => mapAppTokenPayloadToPrincipal(payload)).toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError if tenantId is missing', () => {
    const payload = { userId: DEFAULT_UUID, tenantId: undefined } as any;
    expect(() => mapAppTokenPayloadToPrincipal(payload)).toThrow(UnauthorizedError);
  });

  it('returns authenticated principal if userId and tenantId are present', () => {
    const userId = new UUID('3f2a1b4c-5d6e-47f8-9a0b-8c7d6e5f4a3b');
    const tenantId = new UUID('b7e6c3e2-9f4a-4d7e-8b2c-1a2f3e4d5c6b');
    const payload = { userId, tenantId } as any;
    expect(mapAppTokenPayloadToPrincipal(payload)).toEqual({
      authenticated: true,
      userId,
      tenantId,
    });
  });
});
