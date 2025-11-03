import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { vi, type MockedObject } from 'vitest';

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

export function createMockUserPayload(overrides?: Partial<AppTokenPayload>): AppTokenPayload {
  return {
    sessionId: crypto.randomUUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
    ...overrides,
  };
}

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

export function createMockAuthorizationService(): MockedObject<IAuthorizationService> {
  return {
    can: vi.fn(),
    enforceOrThrow: vi.fn(),
  } as unknown as MockedObject<IAuthorizationService>;
}

export function createMockUseCase<TUseCase>(): MockedObject<TUseCase> {
  return {
    execute: vi.fn(),
  } as unknown as MockedObject<TUseCase>;
}
