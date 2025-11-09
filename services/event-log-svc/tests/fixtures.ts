import type {
  IDatabaseService,
  IEventLogAuthorizationClient,
  IEventService,
  IEventTypeService,
  IPIIAccessLogService,
  IPIIClassificationService,
  IRetentionPolicyService,
} from '@domain/interfaces';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { BaseLogger } from 'pino';
import { type MockedObject, vi } from 'vitest';
import type { IServiceBusConsumer } from '../adapters/messaging/service-bus-consumer.interface';
import type { EventLogServiceDIContainer } from '../di';
import { UUID } from '@intterra/shared-domain/value-objects';

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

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

export function createMockAuthorizationClient(): MockedObject<IEventLogAuthorizationClient> {
  return {
    enforceEventRead: vi.fn().mockResolvedValue(undefined),
    enforceEventCreate: vi.fn().mockResolvedValue(undefined),
    enforceEventTypeManagement: vi.fn().mockResolvedValue(undefined),
    enforceAggregateAccess: vi.fn().mockResolvedValue(undefined),
    enforceRetentionPolicyRead: vi.fn().mockResolvedValue(undefined),
    enforceRetentionPolicyWrite: vi.fn().mockResolvedValue(undefined),
    enforcePIIAuditRead: vi.fn().mockResolvedValue(undefined),
    enforcePIIClassificationRead: vi.fn().mockResolvedValue(undefined),
    enforcePIIClassificationClassify: vi.fn().mockResolvedValue(undefined),
    enforcePIIClassificationWrite: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockRetentionPolicyRepository(): MockedObject<IRetentionPolicyRepository> {
  return {
    create: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    findDefaultPolicy: vi.fn().mockResolvedValue(null),
    findApplicablePolicy: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue(undefined),
    setAsDefault: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn().mockResolvedValue(undefined),
    softDelete: vi.fn().mockResolvedValue(undefined),
  };
}

/**
 * Creates a mock DI container with all services and repositories mocked.
 * Useful for unit testing without real dependencies.
 */
export function createMockDIContainer(): EventLogServiceDIContainer {
  // Mock authorization service
  const mockAuthorizationService: IAuthorizationService = {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };

  // Mock authorization client
  const mockAuthorizationClient = createMockAuthorizationClient();

  // Mock repositories
  const mockEventLogRepository = createMockEventLogRepository();

  const mockEventTypeRepository: IEventTypeRepository = {
    create: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    update: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn().mockResolvedValue(undefined),
  };

  const mockRetentionPolicyRepository = createMockRetentionPolicyRepository();

  const mockPIIAccessLogRepository: IPIIAccessLogRepository = {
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

  const mockPIIClassificationRuleRepository: IPIIClassificationRuleRepository = {
    create: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    findApplicableRules: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue(undefined),
    deactivate: vi.fn().mockResolvedValue(undefined),
    softDelete: vi.fn().mockResolvedValue(undefined),
  };

  const mockEventLogProcessingRepository: IEventLogProcessingRepository = {
    create: vi.fn().mockResolvedValue(undefined),
    findByMessageId: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue(undefined),
    isMessageProcessed: vi.fn().mockResolvedValue(false),
    findReadyForRetry: vi.fn().mockResolvedValue([]),
    cleanupOldRecords: vi.fn().mockResolvedValue(0),
  };

  // Mock services
  const mockEventService: IEventService = {
    getEvents: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    getEventById: vi.fn().mockResolvedValue(null),
    getAggregations: vi.fn().mockResolvedValue({ results: [] }),
    createEventLog: vi.fn().mockResolvedValue(undefined),
  };

  const mockEventTypeService: IEventTypeService = {
    createEventType: vi.fn().mockResolvedValue(undefined),
    getEventTypes: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    updateEventType: vi.fn().mockResolvedValue(undefined),
    deactivateEventType: vi.fn().mockResolvedValue(undefined),
  };

  const mockRetentionPolicyService: IRetentionPolicyService = {
    createPolicy: vi.fn().mockResolvedValue(undefined),
    getPolicyById: vi.fn().mockResolvedValue(null),
    getPolicies: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    getDefaultPolicy: vi.fn().mockResolvedValue(null),
    getApplicablePolicy: vi.fn().mockResolvedValue(null),
    updatePolicy: vi.fn().mockResolvedValue(undefined),
    setAsDefault: vi.fn().mockResolvedValue(undefined),
    deactivatePolicy: vi.fn().mockResolvedValue(undefined),
    deletePolicy: vi.fn().mockResolvedValue(undefined),
  };

  const mockPIIAccessLogService: IPIIAccessLogService = {
    logAccess: vi.fn().mockResolvedValue(undefined),
    getAccessLogs: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    getAccessLogById: vi.fn().mockResolvedValue(null),
    getAccessLogsByEvent: vi.fn().mockResolvedValue([]),
    getHighRiskAccesses: vi.fn().mockResolvedValue([]),
    getUserAccessStats: vi
      .fn()
      .mockResolvedValue({ totalAccesses: 0, uniqueEvents: 0, averageRiskScore: 0, highRiskAccesses: 0 }),
    generateComplianceReport: vi.fn().mockResolvedValue({
      reportId: '',
      generatedAt: '',
      period: { startDate: '', endDate: '' },
      summary: { totalAccesses: 0, highRiskAccesses: 0, complianceViolations: 0, averageRiskScore: 0 },
    }),
    getAuditTrail: vi.fn().mockResolvedValue([]),
  };

  const mockPIIClassificationService: IPIIClassificationService = {
    createRule: vi.fn().mockResolvedValue(undefined),
    getRuleById: vi.fn().mockResolvedValue(null),
    getRules: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    updateRule: vi.fn().mockResolvedValue(undefined),
    deleteRule: vi.fn().mockResolvedValue(undefined),
    classifyEventData: vi.fn().mockResolvedValue({ piiFields: [], overallRisk: 0, complianceRequirements: [] }),
    classifyData: vi.fn().mockResolvedValue({ piiFields: [], overallRisk: 0, complianceRequirements: [] }),
  };
  // Mock Service Bus Consumer
  const mockServiceBusConsumer: IServiceBusConsumer = {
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

  const mockDatabaseService: IDatabaseService = {
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };

  return {
    databaseService: mockDatabaseService,
    authorizationService: mockAuthorizationService,
    authorizationClient: mockAuthorizationClient,
    eventLogRepository: mockEventLogRepository,
    eventTypeRepository: mockEventTypeRepository,
    retentionPolicyRepository: mockRetentionPolicyRepository,
    piiAccessLogRepository: mockPIIAccessLogRepository,
    piiClassificationRuleRepository: mockPIIClassificationRuleRepository,
    eventLogProcessingRepository: mockEventLogProcessingRepository,
    eventService: mockEventService,
    eventTypeService: mockEventTypeService,
    retentionPolicyService: mockRetentionPolicyService,
    piiAccessLogService: mockPIIAccessLogService,
    piiClassificationService: mockPIIClassificationService,
    serviceBusConsumer: mockServiceBusConsumer,
  };
}
