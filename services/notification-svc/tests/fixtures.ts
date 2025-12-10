import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { EventContext } from '@intterra/event-log';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import type { AppTokenPayload } from '@intterra/http';
import { createPinoLoggingContext, Mediator } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationServiceMediator } from '@src/bootstrap';
import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { AllUseCases, UseCaseKey, UseCaseMap } from '@src/features/use-cases';
import { runtimeUseCases } from '@src/features/use-cases';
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
  };
}

export function createMockDatabaseService(): MockedObject<IDatabaseService> {
  return {
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

/**
 * Builds mocked use case objects with the handle method as a vi.fn() mock.
 * This allows you to mock the behavior of individual use cases in tests.
 *
 * @example
 * ```typescript
 * const mockedUseCases = buildMockedRuntimeUseCases();
 * mockedUseCases['health.getReady'].handle.mockResolvedValue(mockResponse);
 *
 * // Or with overrides
 * const mockedUseCases = buildMockedRuntimeUseCases({
 *   'health.getReady': {
 *     handle: vi.fn().mockRejectedValue(new Error('Database unavailable'))
 *   }
 * });
 * ```
 */
export function buildMockedRuntimeUseCases(
  overrides: Partial<Record<UseCaseKey, Partial<{ handle: MockedObject<AllUseCases>['handle'] }>>> = {},
): Record<UseCaseKey, MockedObject<AllUseCases>> {
  const useCases = runtimeUseCases({
    dbService: createMockDatabaseService(),
  });

  const mockedUseCases = {} as Record<UseCaseKey, MockedObject<AllUseCases>>;

  for (const useCase of useCases) {
    const { key } = useCase as AllUseCases;
    const override = overrides[key];

    mockedUseCases[key] = {
      key,
      handle: override?.handle ?? vi.fn(),
    } as MockedObject<AllUseCases>;
  }

  return mockedUseCases;
}

export function buildMockMediator(
  useCases: Record<UseCaseKey, MockedObject<AllUseCases>>,
): NotificationServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: Object.values(useCases),
    middleware: [],
  });
}

export function buildMockedContext(
  overrides: {
    principal?: Principal;
    resolvedTenantId?: UUID;
  } = {},
): Ctx {
  const principal = overrides.principal ?? createMockPrincipal();
  const resolvedTenantId = overrides.resolvedTenantId ?? principal.tenantId;
  const logger = createPinoLoggingContext();
  const eventCtx: EventContext = {
    service: 'notification-svc',
    userId: principal.userId,
    tenantId: resolvedTenantId,
    occurredAt: new Date().toISOString(),
  };
  const events = createEventLoggingContext(eventCtx);
  return {
    principal,
    resolvedTenantId,
    ...logger,
    ...events,
  };
}
