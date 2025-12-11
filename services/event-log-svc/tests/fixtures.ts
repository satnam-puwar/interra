import type { EventLog, PIILevel } from '@domain/entities';
import type { IDatabaseService, IPIIClassifier, IPIIHandler } from '@domain/interfaces';
import type { IServiceBusConsumer } from '@domain/interfaces/service-bus-consumer.interface';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import { runtimeUseCases } from '@features/use-cases';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { EventContext } from '@intterra/event-log';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import { Mediator } from '@intterra/mediator';
import type { IMessagePublisher } from '@intterra/message-bus';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EventLogServiceDIContainer, EventLogServiceMediator } from '@src/bootstrap';
import { type AllUseCases, type UseCaseKey, type UseCaseMap } from '@src/features/use-cases';
import type { BaseLogger } from 'pino';
import { vi, type MockedObject } from 'vitest';

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');
export const tenant2Id = new UUID('77498291-cd19-4d59-a9a9-826c467812de');

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

export function createMockLogger(): BaseLogger {
  return {
    level: 'info',
    msgPrefix: '',
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
    fatal: vi.fn(),
    silent: vi.fn(),
  } as BaseLogger;
}

export function createMockEventLogRepository(): MockedObject<IEventLogRepository> {
  return {
    create: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    aggregate: vi.fn().mockResolvedValue({ results: [] }),
  };
}

export function createMockRetentionPolicyRepository(): MockedObject<IRetentionPolicyRepository> {
  return {
    save: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    findDefaultPolicy: vi.fn().mockResolvedValue(null),
    findApplicablePolicy: vi.fn().mockResolvedValue(null),
  };
}

export function createMockAuthorizationService(): MockedObject<IAuthorizationService> {
  return {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockPiiHandler(): MockedObject<IPIIHandler> {
  return {
    applyPIIHandling: vi.fn((event: EventLog, _piiLevel: PIILevel) => event),
    logAccess: vi.fn().mockResolvedValue({}),
  };
}

/**
 * Builds mocked use case objects with the handle method as a vi.fn() mock.
 * This allows you to mock the behavior of individual use cases in tests.
 *
 * NOTE: This creates minimal mocked use cases. If you need specific use cases mocked,
 * pass overrides or use buildMockMediator with your own use case mocks.
 *
 * @example
 * ```typescript
 * const mockedUseCases = buildMockedRuntimeUseCases({
 *   'event.create': {
 *     handle: vi.fn().mockResolvedValue({ event: mockEvent })
 *   }
 * });
 * ```
 */
export function buildMockedRuntimeUseCases(
  overrides: Partial<Record<UseCaseKey, Partial<{ handle: MockedObject<AllUseCases>['handle'] }>>> = {},
): Record<UseCaseKey, MockedObject<AllUseCases>> {
  const mockedUseCases = {} as Record<UseCaseKey, MockedObject<AllUseCases>>;

  // Get all use case keys by instantiating runtime use cases with minimal deps
  const minimalDeps = {
    authorizationService: createMockAuthorizationService(),
    eventLogRepository: createMockEventLogRepository(),
    eventTypeRepository: createMockEventLogTypeRepository(),
    retentionPolicyRepository: createMockRetentionPolicyRepository(),
    piiAccessLogRepository: createMockIPIIAccessLogRepository(),
    piiClassificationRuleRepository: createMockPIIClassificationRuleRepository(),
    piiHandler: createMockPiiHandler(),
    piiClassifier: createMockPiiClassificationService(),
    dbService: createMockDatabaseService(),
  };

  const allUseCases = runtimeUseCases(minimalDeps);

  // Create mocked handlers for all use cases
  for (const useCase of allUseCases) {
    const useCaseKey = useCase.key as UseCaseKey;
    const override = overrides[useCaseKey];

    mockedUseCases[useCaseKey] = {
      key: useCaseKey,
      handle: override?.handle ?? vi.fn(),
    } as MockedObject<AllUseCases>;
  }

  return mockedUseCases;
}

export function buildMockMediator(useCases: Record<UseCaseKey, MockedObject<AllUseCases>>): EventLogServiceMediator {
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
  const eventCtx: EventContext = {
    service: 'attachment-svc',
    userId: principal.userId,
    tenantId: resolvedTenantId,
    occurredAt: new Date().toISOString(),
  };
  const loggerCtx = { logger: createMockLogger() };
  const events = createEventLoggingContext(eventCtx);
  return {
    principal,
    resolvedTenantId,
    ...loggerCtx,
    ...events,
  };
}

export function createMockEventLogTypeRepository(): MockedObject<IEventTypeRepository> {
  return {
    save: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
  };
}

export function createMockEventLogProcessingRepository(): MockedObject<IEventLogProcessingRepository> {
  return {
    create: vi.fn().mockResolvedValue(undefined),
    findByMessageId: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue(undefined),
    isMessageProcessed: vi.fn().mockResolvedValue(false),
    findReadyForRetry: vi.fn().mockResolvedValue([]),
    cleanupOldRecords: vi.fn().mockResolvedValue(0),
  };
}

export function createMockServiceBusConsumer(): MockedObject<IServiceBusConsumer> {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    healthCheck: vi.fn().mockReturnValue({
      healthy: true,
      started: true,
      connected: true,
      receiverActive: true,
    }),
    started: true,
  };
}

export function createMockIPIIAccessLogRepository(): MockedObject<IPIIAccessLogRepository> {
  return {
    create: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    findByEventLogId: vi.fn().mockResolvedValue([]),
    findByPrincipalId: vi.fn().mockResolvedValue([]),
    findHighRiskAccesses: vi.fn().mockResolvedValue([]),
    getAccessStats: vi
      .fn()
      .mockResolvedValue({ totalAccesses: 0, uniqueEvents: 0, averageRiskScore: 0, highRiskAccesses: 0 }),
  };
}

export function createMockPIIClassificationRuleRepository(): MockedObject<IPIIClassificationRuleRepository> {
  return {
    save: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    findApplicableRules: vi.fn().mockResolvedValue([]),
  };
}

export function createMockDatabaseService(): MockedObject<IDatabaseService> {
  return {
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockPiiClassificationService(): MockedObject<IPIIClassifier> {
  return {
    classifyEventData: vi.fn().mockResolvedValue({
      classifiedData: {},
      piiFields: [],
    }),
  };
}

const createMockEventLogPublisher: () => MockedObject<IMessagePublisher> = () => ({
  publish: vi.fn().mockResolvedValue(undefined),
  publishBatch: vi.fn().mockResolvedValue(undefined),
  close: vi.fn(),
});

/**
 * Creates a mock DI container with all services and repositories mocked.
 * Useful for unit testing without real dependencies.
 */
export function createMockDIContainer(overrides?: Partial<EventLogServiceDIContainer>): EventLogServiceDIContainer {
  // Mock authorization service
  const mockAuthorizationService = createMockAuthorizationService();
  const mockServiceBusConsumer: IServiceBusConsumer = createMockServiceBusConsumer();
  const mockDatabaseService = createMockDatabaseService();
  const mockEventLogPublisher = createMockEventLogPublisher();
  const mockPiiClassifier = createMockPiiClassificationService();

  // Mock repositories
  const mockEventLogRepository = createMockEventLogRepository();
  const mockEventTypeRepository = createMockEventLogTypeRepository();
  const mockRetentionPolicyRepository = createMockRetentionPolicyRepository();
  const mockPIIAccessLogRepository = createMockIPIIAccessLogRepository();
  const mockPIIClassificationRuleRepository = createMockPIIClassificationRuleRepository();
  // const mockEventLogProcessingRepository: IEventLogProcessingRepository = createMockEventLogProcessingRepository();

  const mediator = buildMockMediator(buildMockedRuntimeUseCases());

  return {
    authorizationService: mockAuthorizationService,
    dbService: mockDatabaseService,
    eventLogPublisher: mockEventLogPublisher,
    eventLogRepository: mockEventLogRepository,
    eventTypeRepository: mockEventTypeRepository,
    piiAccessLogRepository: mockPIIAccessLogRepository,
    piiClassificationRuleRepository: mockPIIClassificationRuleRepository,
    piiClassifier: mockPiiClassifier,
    piiHandler: createMockPiiHandler(),
    retentionPolicyRepository: mockRetentionPolicyRepository,
    serviceBusConsumer: mockServiceBusConsumer,
    mediator,
    ...overrides,
  };
}
