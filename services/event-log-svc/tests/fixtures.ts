import type { BaseLogger } from 'pino';
import { vi } from 'vitest';
import type { EventLogServiceDIContainer } from '../di';
import type { Kysely } from 'kysely';
import type { EventLogDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { IEventService } from '@domain/interfaces/event-service';
import type { IEventTypeService } from '@domain/interfaces/event-type-service';
import type { IRetentionPolicyService } from '@domain/interfaces/retention-policy-service';
import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import type { IPIIClassificationService } from '@domain/interfaces/pii-classification-service';
import type { IServiceBusConsumer } from '../adapters/messaging/service-bus-consumer.interface';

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

/**
 * Creates a mock DI container with all services and repositories mocked.
 * Useful for unit testing without real dependencies.
 */
export function createMockDIContainer(): EventLogServiceDIContainer {
  // Mock database
  const mockDatabase = {
    selectFrom: vi.fn().mockReturnThis(),
    selectNoFrom: vi.fn().mockReturnThis(),
    insertInto: vi.fn().mockReturnThis(),
    updateTable: vi.fn().mockReturnThis(),
    deleteFrom: vi.fn().mockReturnThis(),
    execute: vi.fn(),
    executeTakeFirst: vi.fn(),
    executeTakeFirstOrThrow: vi.fn(),
  } as unknown as Kysely<EventLogDatabase>;

  // Mock authorization service
  const mockAuthorizationService: IAuthorizationService = {
    enforce: vi.fn().mockResolvedValue(true),
    batchEnforce: vi.fn().mockResolvedValue([true]),
  } as unknown as IAuthorizationService;

  // Mock authorization client
  const mockAuthorizationClient = {
    enforce: vi.fn().mockResolvedValue(true),
    batchEnforce: vi.fn().mockResolvedValue([true]),
  } as unknown as EventLogAuthorizationClient;

  // Mock repositories
  const mockEventLogRepository: IEventLogRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    search: vi.fn(),
  } as unknown as IEventLogRepository;

  const mockEventTypeRepository: IEventTypeRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findByName: vi.fn(),
  } as unknown as IEventTypeRepository;

  const mockRetentionPolicyRepository: IRetentionPolicyRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  } as unknown as IRetentionPolicyRepository;

  const mockPIIAccessLogRepository: IPIIAccessLogRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  } as unknown as IPIIAccessLogRepository;

  const mockPIIClassificationRuleRepository: IPIIClassificationRuleRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  } as unknown as IPIIClassificationRuleRepository;

  const mockEventLogProcessingRepository: IEventLogProcessingRepository = {
    findById: vi.fn(),
    findByIdWithTenant: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    isMessageProcessed: vi.fn().mockResolvedValue(false),
  } as unknown as IEventLogProcessingRepository;

  // Mock services
  const mockEventService: IEventService = {
    createEvent: vi.fn(),
    getEvent: vi.fn(),
    listEvents: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
    searchEvents: vi.fn(),
  } as unknown as IEventService;

  const mockEventTypeService: IEventTypeService = {
    createEventType: vi.fn(),
    getEventType: vi.fn(),
    listEventTypes: vi.fn(),
    updateEventType: vi.fn(),
    deleteEventType: vi.fn(),
  } as unknown as IEventTypeService;

  const mockRetentionPolicyService: IRetentionPolicyService = {
    createRetentionPolicy: vi.fn(),
    getRetentionPolicy: vi.fn(),
    listRetentionPolicies: vi.fn(),
    updateRetentionPolicy: vi.fn(),
    deleteRetentionPolicy: vi.fn(),
  } as unknown as IRetentionPolicyService;

  const mockPIIAccessLogService: IPIIAccessLogService = {
    logAccess: vi.fn(),
    getAccessLog: vi.fn(),
    listAccessLogs: vi.fn(),
  } as unknown as IPIIAccessLogService;

  const mockPIIClassificationService: IPIIClassificationService = {
    createRule: vi.fn(),
    getRule: vi.fn(),
    listRules: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    classifyData: vi.fn(),
  } as unknown as IPIIClassificationService;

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

  return {
    database: mockDatabase,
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

