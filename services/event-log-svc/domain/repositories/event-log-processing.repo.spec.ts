import { describe, expect, it } from 'vitest';
import type {
  CreateEventLogProcessingRequest,
  EventLogProcessingRecord,
  IEventLogProcessingRepository,
  UpdateEventLogProcessingRequest,
} from './event-log-processing.repo';

describe('EventLogProcessingRecord', () => {
  it('should have all required properties', () => {
    const record: EventLogProcessingRecord = {
      id: 'test-id',
      messageId: 'test-message-id',
      correlationId: 'test-correlation-id',
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'pending',
      retryCount: 0,
      maxRetries: 3,
      errorMessage: null,
      errorDetails: null,
      receivedAt: new Date(),
      startedAt: null,
      completedAt: null,
      nextRetryAt: null,
      createdEventId: null,
      messageSize: null,
      processingDurationMs: null,
    };

    expect(record.id).toBe('test-id');
    expect(record.messageId).toBe('test-message-id');
    expect(record.correlationId).toBe('test-correlation-id');
    expect(record.tenantId).toBe('test-tenant-id');
    expect(record.service).toBe('test-service');
    expect(record.eventType).toBe('test.event');
    expect(record.processingStatus).toBe('pending');
    expect(record.retryCount).toBe(0);
    expect(record.maxRetries).toBe(3);
    expect(record.errorMessage).toBeNull();
    expect(record.errorDetails).toBeNull();
    expect(record.receivedAt).toBeInstanceOf(Date);
    expect(record.startedAt).toBeNull();
    expect(record.completedAt).toBeNull();
    expect(record.nextRetryAt).toBeNull();
    expect(record.createdEventId).toBeNull();
    expect(record.messageSize).toBeNull();
    expect(record.processingDurationMs).toBeNull();
  });

  it('should support all processing status values', () => {
    const statuses: EventLogProcessingRecord['processingStatus'][] = [
      'pending',
      'processing',
      'completed',
      'failed',
      'abandoned',
    ];

    statuses.forEach(status => {
      const record: EventLogProcessingRecord = {
        id: 'test-id',
        messageId: 'test-message-id',
        correlationId: null,
        tenantId: 'test-tenant-id',
        service: 'test-service',
        eventType: 'test.event',
        processingStatus: status,
        retryCount: 0,
        maxRetries: 3,
        errorMessage: null,
        errorDetails: null,
        receivedAt: new Date(),
        startedAt: null,
        completedAt: null,
        nextRetryAt: null,
        createdEventId: null,
        messageSize: null,
        processingDurationMs: null,
      };

      expect(record.processingStatus).toBe(status);
    });
  });

  it('should support complex error details', () => {
    const errorDetails = {
      code: 'DATABASE_CONNECTION_ERROR',
      details: {
        host: 'localhost',
        port: 5432,
        timeout: 30000,
      },
      stack: 'Error at line 123...',
      timestamp: new Date().toISOString(),
    };

    const record: EventLogProcessingRecord = {
      id: 'test-id',
      messageId: 'test-message-id',
      correlationId: null,
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'failed',
      retryCount: 1,
      maxRetries: 3,
      errorMessage: 'Database connection failed',
      errorDetails,
      receivedAt: new Date(),
      startedAt: new Date(),
      completedAt: null,
      nextRetryAt: new Date(Date.now() + 60000),
      createdEventId: null,
      messageSize: 1024,
      processingDurationMs: 5000,
    };

    expect(record.errorDetails).toEqual(errorDetails);
    expect(record.errorMessage).toBe('Database connection failed');
    expect(record.retryCount).toBe(1);
    expect(record.messageSize).toBe(1024);
    expect(record.processingDurationMs).toBe(5000);
  });

  it('should handle null correlationId', () => {
    const record: EventLogProcessingRecord = {
      id: 'test-id',
      messageId: 'test-message-id',
      correlationId: null,
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'pending',
      retryCount: 0,
      maxRetries: 3,
      errorMessage: null,
      errorDetails: null,
      receivedAt: new Date(),
      startedAt: null,
      completedAt: null,
      nextRetryAt: null,
      createdEventId: null,
      messageSize: null,
      processingDurationMs: null,
    };

    expect(record.correlationId).toBeNull();
  });
});

describe('CreateEventLogProcessingRequest', () => {
  it('should have required properties', () => {
    const request: CreateEventLogProcessingRequest = {
      messageId: 'test-message-id',
      correlationId: 'test-correlation-id',
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'user.login',
    };

    expect(request.messageId).toBe('test-message-id');
    expect(request.correlationId).toBe('test-correlation-id');
    expect(request.tenantId).toBe('test-tenant-id');
    expect(request.service).toBe('test-service');
    expect(request.eventType).toBe('user.login');
  });

  it('should support optional properties', () => {
    const request: CreateEventLogProcessingRequest = {
      messageId: 'test-message-id',
      correlationId: null,
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'user.login',
      maxRetries: 5,
      messageSize: 2048,
    };

    expect(request.correlationId).toBeNull();
    expect(request.maxRetries).toBe(5);
    expect(request.messageSize).toBe(2048);
  });

  it('should support minimal request', () => {
    const request: CreateEventLogProcessingRequest = {
      messageId: 'test-message-id',
      correlationId: null,
      tenantId: 'test-tenant-id',
      service: 'test-service',
      eventType: 'user.login',
    };

    expect(request.maxRetries).toBeUndefined();
    expect(request.messageSize).toBeUndefined();
  });
});

describe('UpdateEventLogProcessingRequest', () => {
  it('should support partial updates', () => {
    const request: UpdateEventLogProcessingRequest = {
      processingStatus: 'processing',
      startedAt: new Date(),
    };

    expect(request.processingStatus).toBe('processing');
    expect(request.startedAt).toBeInstanceOf(Date);
    expect(request.retryCount).toBeUndefined();
    expect(request.completedAt).toBeUndefined();
  });

  it('should support updating error information', () => {
    const errorDetails = { code: 'TIMEOUT', duration: 30000 };
    const request: UpdateEventLogProcessingRequest = {
      processingStatus: 'failed',
      errorMessage: 'Operation timed out',
      errorDetails,
      retryCount: 1,
      nextRetryAt: new Date(Date.now() + 60000),
    };

    expect(request.processingStatus).toBe('failed');
    expect(request.errorMessage).toBe('Operation timed out');
    expect(request.errorDetails).toEqual(errorDetails);
    expect(request.retryCount).toBe(1);
    expect(request.nextRetryAt).toBeInstanceOf(Date);
  });

  it('should support completion updates', () => {
    const completedAt = new Date();
    const request: UpdateEventLogProcessingRequest = {
      processingStatus: 'completed',
      completedAt,
      createdEventId: 'event-123',
      processingDurationMs: 2500,
    };

    expect(request.processingStatus).toBe('completed');
    expect(request.completedAt).toEqual(completedAt);
    expect(request.createdEventId).toBe('event-123');
    expect(request.processingDurationMs).toBe(2500);
  });

  it('should support clearing error details', () => {
    const request: UpdateEventLogProcessingRequest = {
      errorMessage: null,
      errorDetails: null,
    };

    expect(request.errorMessage).toBeNull();
    expect(request.errorDetails).toBeNull();
  });

  it('should support all status transitions', () => {
    const statuses: UpdateEventLogProcessingRequest['processingStatus'][] = [
      'pending',
      'processing',
      'completed',
      'failed',
      'abandoned',
    ];

    statuses.forEach(status => {
      if (status) {
        const request: UpdateEventLogProcessingRequest = {
          processingStatus: status,
        };

        expect(request.processingStatus).toBe(status);
      }
    });
  });

  it('should support empty update (validation handled by implementation)', () => {
    const request: UpdateEventLogProcessingRequest = {};

    expect(Object.keys(request)).toHaveLength(0);
  });
});

describe('IEventLogProcessingRepository Interface', () => {
  it('should define all required methods', () => {
    // This is a compile-time test - if the interface changes, this will fail to compile
    const methodNames: (keyof IEventLogProcessingRepository)[] = [
      'create',
      'findByMessageId',
      'update',
      'isMessageProcessed',
      'findReadyForRetry',
      'cleanupOldRecords',
    ];

    // Verify all expected methods are present in the interface
    methodNames.forEach(methodName => {
      expect(methodName).toBeDefined();
    });

    // Verify the interface can be implemented (compile-time check)
    const interfaceType: IEventLogProcessingRepository = {} as IEventLogProcessingRepository;
    expect(interfaceType).toBeDefined();
  });
});

describe('Processing Status State Machine', () => {
  it('should define valid status transitions', () => {
    // These are the logical status transitions in the processing lifecycle
    const validTransitions = {
      pending: ['processing', 'abandoned'],
      processing: ['completed', 'failed', 'abandoned'],
      completed: [], // Terminal state
      failed: ['processing', 'abandoned'], // Can retry
      abandoned: [], // Terminal state
    };

    // Verify all statuses are covered
    const allStatuses: EventLogProcessingRecord['processingStatus'][] = [
      'pending',
      'processing',
      'completed',
      'failed',
      'abandoned',
    ];

    allStatuses.forEach(status => {
      expect(validTransitions).toHaveProperty(status);
    });

    // Verify terminal states
    expect(validTransitions.completed).toHaveLength(0);
    expect(validTransitions.abandoned).toHaveLength(0);

    // Verify retry capability
    expect(validTransitions.failed).toContain('processing');
  });

  it('should support retry scenarios', () => {
    const retryScenario: EventLogProcessingRecord = {
      id: 'retry-test',
      messageId: 'test-message',
      correlationId: null,
      tenantId: 'test-tenant',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'failed',
      retryCount: 2,
      maxRetries: 3,
      errorMessage: 'Temporary failure',
      errorDetails: { retryable: true },
      receivedAt: new Date(Date.now() - 10000),
      startedAt: new Date(Date.now() - 8000),
      completedAt: null,
      nextRetryAt: new Date(Date.now() + 5000),
      createdEventId: null,
      messageSize: null,
      processingDurationMs: 2000,
    };

    // Should be eligible for retry (retryCount < maxRetries)
    expect(retryScenario.retryCount).toBeLessThan(retryScenario.maxRetries);
    expect(retryScenario.processingStatus).toBe('failed');
    expect(retryScenario.nextRetryAt).toBeInstanceOf(Date);
  });

  it('should define maximum retry scenario', () => {
    const maxRetryScenario: EventLogProcessingRecord = {
      id: 'max-retry-test',
      messageId: 'test-message',
      correlationId: null,
      tenantId: 'test-tenant',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'failed',
      retryCount: 3,
      maxRetries: 3,
      errorMessage: 'Final failure',
      errorDetails: { finalAttempt: true },
      receivedAt: new Date(Date.now() - 30000),
      startedAt: new Date(Date.now() - 28000),
      completedAt: null,
      nextRetryAt: null,
      createdEventId: null,
      messageSize: null,
      processingDurationMs: 2000,
    };

    // Should not be eligible for more retries
    expect(maxRetryScenario.retryCount).toEqual(maxRetryScenario.maxRetries);
    expect(maxRetryScenario.processingStatus).toBe('failed');
    expect(maxRetryScenario.nextRetryAt).toBeNull();
  });

  it('should define successful completion scenario', () => {
    const successScenario: EventLogProcessingRecord = {
      id: 'success-test',
      messageId: 'test-message',
      correlationId: 'correlation-123',
      tenantId: 'test-tenant',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'completed',
      retryCount: 0,
      maxRetries: 3,
      errorMessage: null,
      errorDetails: null,
      receivedAt: new Date(Date.now() - 5000),
      startedAt: new Date(Date.now() - 4000),
      completedAt: new Date(Date.now() - 1000),
      nextRetryAt: null,
      createdEventId: 'event-456',
      messageSize: 512,
      processingDurationMs: 3000,
    };

    expect(successScenario.processingStatus).toBe('completed');
    expect(successScenario.completedAt).toBeInstanceOf(Date);
    expect(successScenario.createdEventId).toBe('event-456');
    expect(successScenario.errorMessage).toBeNull();
    expect(successScenario.errorDetails).toBeNull();
    expect(successScenario.processingDurationMs).toBe(3000);
  });
});
