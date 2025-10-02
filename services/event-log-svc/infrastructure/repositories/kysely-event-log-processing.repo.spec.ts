import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NotFoundError, ValidationError } from '../../../../lib/errors';
import type { CreateEventLogProcessingRequest } from '../../domain/repositories/event-log-processing.repo';
import type { EventLogDatabase } from '../database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { KyselyEventLogProcessingRepository } from './kysely-event-log-processing.repo';

describe('KyselyEventLogProcessingRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: KyselyEventLogProcessingRepository;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

  const testUserId = new UUID();
  const testTenantId = new UUID();
  const otherTenantId = new UUID();

  const mockPrincipal: Principal = {
    userId: testUserId,
    tenantId: testTenantId,
    authenticated: true,
  };

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    testPgContainer = snapshot.pgContainer;
  }, 30000); // 30 second timeout for container setup

  afterAll(async () => {
    await testPgContainer?.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await testPgContainer.restoreSnapshot();
    db = new Kysely<EventLogDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repository = new KyselyEventLogProcessingRepository(db);
  });

  describe('create', () => {
    it('should create a new processing record with default values', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'msg-123',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const result = await repository.create(request, mockPrincipal, testTenantId);

      expect(result.id).toBeDefined();
      expect(result.messageId).toBe(request.messageId);
      expect(result.correlationId).toBe(request.correlationId);
      expect(result.tenantId).toBe(request.tenantId);
      expect(result.service).toBe(request.service);
      expect(result.eventType).toBe(request.eventType);
      expect(result.processingStatus).toBe('pending');
      expect(result.retryCount).toBe(0);
      expect(result.maxRetries).toBe(3);
      expect(result.errorMessage).toBeNull();
      expect(result.errorDetails).toBeNull();
      expect(result.receivedAt).toBeInstanceOf(Date);
      expect(result.startedAt).toBeNull();
      expect(result.completedAt).toBeNull();
      expect(result.nextRetryAt).toBeNull();
      expect(result.createdEventId).toBeNull();
      expect(result.messageSize).toBeNull();
      expect(result.processingDurationMs).toBeNull();
    });

    it('should create processing record with custom values', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'test-message-456',
        correlationId: null,
        tenantId: testTenantId.attributes.value,
        service: 'auth-service',
        eventType: 'user.logout',
        maxRetries: 5,
        messageSize: 1024,
      };

      const result = await repository.create(request, mockPrincipal, testTenantId);

      expect(result.messageId).toBe(request.messageId);
      expect(result.correlationId).toBeNull();
      expect(result.maxRetries).toBe(5);
      expect(result.messageSize).toBe(1024);
    });
  });

  describe('findByMessageId', () => {
    it('should find processing record by message ID', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'find-test-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      const found = await repository.findByMessageId(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(found).not.toBeNull();
      expect(found!.id).toBe(created.id);
      expect(found!.messageId).toBe(request.messageId);
      expect(found!.tenantId).toBe(request.tenantId);
    });

    it('should return null for non-existent message ID', async () => {
      const result = await repository.findByMessageId(
        'non-existent-message',
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBeNull();
    });

    it('should enforce tenant isolation', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'tenant-isolation-test',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      await repository.create(request, mockPrincipal, testTenantId);

      // Try to find with different tenant ID
      const result = await repository.findByMessageId(
        request.messageId,
        mockPrincipal,
        otherTenantId,
      );

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    let createdRecord: Awaited<ReturnType<typeof repository.create>>;

    beforeEach(async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'update-test-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };
      createdRecord = await repository.create(request, mockPrincipal, testTenantId);
    });

    it('should update processing status', async () => {
      const now = new Date();
      const updateRequest = {
        processingStatus: 'processing' as const,
        startedAt: now,
      };

      const result = await repository.update(
        createdRecord.id,
        updateRequest,
        mockPrincipal,
        testTenantId,
      );

      expect(result.processingStatus).toBe('processing');
      expect(result.startedAt).toEqual(now);
    });

    it('should update error information', async () => {
      const errorDetails = { code: 'CONNECTION_TIMEOUT', timeout: 30000 };
      const updateRequest = {
        processingStatus: 'failed' as const,
        errorMessage: 'Database connection timeout',
        errorDetails,
        retryCount: 1,
      };

      const result = await repository.update(
        createdRecord.id,
        updateRequest,
        mockPrincipal,
        testTenantId,
      );

      expect(result.processingStatus).toBe('failed');
      expect(result.errorMessage).toBe('Database connection timeout');
      expect(result.errorDetails).toEqual(errorDetails);
      expect(result.retryCount).toBe(1);
    });

    it('should update completion information', async () => {
      const completedAt = new Date();
      const updateRequest = {
        processingStatus: 'completed' as const,
        completedAt,
        createdEventId: null,
        processingDurationMs: 1500,
      };

      const result = await repository.update(
        createdRecord.id,
        updateRequest,
        mockPrincipal,
        testTenantId,
      );

      expect(result.processingStatus).toBe('completed');
      expect(result.completedAt).toEqual(completedAt);
      expect(result.createdEventId).toBeNull();
      expect(result.processingDurationMs).toBe(1500);
    });

    it('should handle null error details', async () => {
      const updateRequest = {
        errorDetails: null,
      };

      const result = await repository.update(
        createdRecord.id,
        updateRequest,
        mockPrincipal,
        testTenantId,
      );

      expect(result.errorDetails).toBeNull();
    });

    it('should throw ValidationError when no fields to update', async () => {
      await expect(
        repository.update(createdRecord.id, {}, mockPrincipal, testTenantId),
      ).rejects.toThrow(ValidationError);
    });

    it('should throw NotFoundError for non-existent record', async () => {
      const updateRequest = {
        processingStatus: 'completed' as const,
      };

      await expect(
        repository.update(new UUID().attributes.value, updateRequest, mockPrincipal, testTenantId),
      ).rejects.toThrow(NotFoundError);
    });

    it('should enforce tenant isolation on updates', async () => {
      const updateRequest = {
        processingStatus: 'completed' as const,
      };

      await expect(
        repository.update(createdRecord.id, updateRequest, mockPrincipal, otherTenantId),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('isMessageProcessed', () => {
    it('should return false for new/pending messages', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'pending-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      await repository.create(request, mockPrincipal, testTenantId);

      const result = await repository.isMessageProcessed(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(false);
    });

    it('should return false for processing messages', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'processing-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        { processingStatus: 'processing' },
        mockPrincipal,
        testTenantId,
      );

      const result = await repository.isMessageProcessed(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(false);
    });

    it('should return false for failed messages', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'failed-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        { processingStatus: 'failed' },
        mockPrincipal,
        testTenantId,
      );

      const result = await repository.isMessageProcessed(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(false);
    });

    it('should return true for completed messages', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'completed-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        { processingStatus: 'completed' },
        mockPrincipal,
        testTenantId,
      );

      const result = await repository.isMessageProcessed(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(true);
    });

    it('should return true for abandoned messages', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'abandoned-message',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        { processingStatus: 'abandoned' },
        mockPrincipal,
        testTenantId,
      );

      const result = await repository.isMessageProcessed(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(true);
    });

    it('should return false for non-existent messages', async () => {
      const result = await repository.isMessageProcessed(
        'non-existent-message',
        mockPrincipal,
        testTenantId,
      );

      expect(result).toBe(false);
    });
  });

  describe('findReadyForRetry', () => {
    it('should find failed messages ready for retry', async () => {
      // Create failed message ready for retry
      const request1: CreateEventLogProcessingRequest = {
        messageId: 'retry-ready-1',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        maxRetries: 3,
      };

      const created1 = await repository.create(request1, mockPrincipal, testTenantId);
      await repository.update(
        created1.id,
        {
          processingStatus: 'failed',
          retryCount: 1,
          nextRetryAt: new Date(Date.now() - 1000), // Past time
        },
        mockPrincipal,
        testTenantId,
      );

      // Create failed message not ready for retry
      const request2: CreateEventLogProcessingRequest = {
        messageId: 'retry-not-ready',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        maxRetries: 3,
      };

      const created2 = await repository.create(request2, mockPrincipal, testTenantId);
      await repository.update(
        created2.id,
        {
          processingStatus: 'failed',
          retryCount: 1,
          nextRetryAt: new Date(Date.now() + 10000), // Future time
        },
        mockPrincipal,
        testTenantId,
      );

      const results = await repository.findReadyForRetry();

      expect(results).toHaveLength(1);
      expect(results[0].messageId).toBe('retry-ready-1');
    });

    it('should find failed messages with null nextRetryAt', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'retry-null-time',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        maxRetries: 3,
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        {
          processingStatus: 'failed',
          retryCount: 1,
          nextRetryAt: null,
        },
        mockPrincipal,
        testTenantId,
      );

      const results = await repository.findReadyForRetry();

      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some(r => r.messageId === 'retry-null-time')).toBe(true);
    });

    it('should not return messages that exceeded max retries', async () => {
      const request: CreateEventLogProcessingRequest = {
        messageId: 'max-retries-exceeded',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        maxRetries: 2,
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        {
          processingStatus: 'failed',
          retryCount: 2, // Equals maxRetries
        },
        mockPrincipal,
        testTenantId,
      );

      const results = await repository.findReadyForRetry();

      expect(results.some(r => r.messageId === 'max-retries-exceeded')).toBe(false);
    });

    it('should respect limit parameter', async () => {
      // Create multiple failed messages
      for (let i = 0; i < 5; i++) {
        const request: CreateEventLogProcessingRequest = {
          messageId: `retry-limit-test-${i}`,
          correlationId: new UUID().attributes.value,
          tenantId: testTenantId.attributes.value,
          service: 'test-service',
          eventType: 'test.event',
        };

        const created = await repository.create(request, mockPrincipal, testTenantId);
        await repository.update(
          created.id,
          { processingStatus: 'failed', retryCount: 0 },
          mockPrincipal,
          testTenantId,
        );
      }

      const results = await repository.findReadyForRetry(2);

      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should order by receivedAt ascending', async () => {
      // Create messages with different received times
      const request1: CreateEventLogProcessingRequest = {
        messageId: 'order-test-1',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created1 = await repository.create(request1, mockPrincipal, testTenantId);

      // Wait a bit to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const request2: CreateEventLogProcessingRequest = {
        messageId: 'order-test-2',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created2 = await repository.create(request2, mockPrincipal, testTenantId);

      // Set both to failed
      await repository.update(
        created1.id,
        { processingStatus: 'failed', retryCount: 0 },
        mockPrincipal,
        testTenantId,
      );
      await repository.update(
        created2.id,
        { processingStatus: 'failed', retryCount: 0 },
        mockPrincipal,
        testTenantId,
      );

      const results = await repository.findReadyForRetry();
      const orderTestResults = results.filter(r => r.messageId.startsWith('order-test-'));

      if (orderTestResults.length === 2) {
        expect(orderTestResults[0].receivedAt.getTime()).toBeLessThanOrEqual(
          orderTestResults[1].receivedAt.getTime(),
        );
      }
    });
  });

  describe('cleanupOldRecords', () => {
    it('should delete old completed records', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10); // 10 days ago

      const request: CreateEventLogProcessingRequest = {
        messageId: 'cleanup-completed',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);

      // Manually update the record to have old completion time
      await db
        .updateTable('event_log.event_log_processing')
        .set({
          processingStatus: 'completed',
          completedAt: oldDate,
        })
        .where('id', '=', created.id)
        .execute();

      const deletedCount = await repository.cleanupOldRecords(5); // Delete records older than 5 days

      expect(deletedCount).toBeGreaterThanOrEqual(1);

      // Verify record was deleted
      const found = await repository.findByMessageId(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );
      expect(found).toBeNull();
    });

    it('should delete old abandoned records', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10); // 10 days ago

      const request: CreateEventLogProcessingRequest = {
        messageId: 'cleanup-abandoned',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);

      // Manually update the record to have old completion time
      await db
        .updateTable('event_log.event_log_processing')
        .set({
          processingStatus: 'abandoned',
          completedAt: oldDate,
        })
        .where('id', '=', created.id)
        .execute();

      const deletedCount = await repository.cleanupOldRecords(5);

      expect(deletedCount).toBeGreaterThanOrEqual(1);
    });

    it('should not delete recent records', async () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 2); // 2 days ago

      const request: CreateEventLogProcessingRequest = {
        messageId: 'cleanup-recent',
        correlationId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
      };

      const created = await repository.create(request, mockPrincipal, testTenantId);
      await repository.update(
        created.id,
        {
          processingStatus: 'completed',
          completedAt: recentDate,
        },
        mockPrincipal,
        testTenantId,
      );

      await repository.cleanupOldRecords(5);

      // Verify record was not deleted
      const found = await repository.findByMessageId(
        request.messageId,
        mockPrincipal,
        testTenantId,
      );
      expect(found).not.toBeNull();
    });

    it('should not delete active records (pending, processing, failed)', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);

      const statuses = ['pending', 'processing', 'failed'] as const;

      for (const status of statuses) {
        const request: CreateEventLogProcessingRequest = {
          messageId: `cleanup-active-${status}`,
          correlationId: new UUID().attributes.value,
          tenantId: testTenantId.attributes.value,
          service: 'test-service',
          eventType: 'test.event',
        };

        const created = await repository.create(request, mockPrincipal, testTenantId);

        // Manually update to old received time but keep active status
        await db
          .updateTable('event_log.event_log_processing')
          .set({
            processingStatus: status,
            receivedAt: oldDate,
          })
          .where('id', '=', created.id)
          .execute();
      }

      await repository.cleanupOldRecords(5);

      // Verify active records were not deleted
      for (const status of statuses) {
        const found = await repository.findByMessageId(
          `cleanup-active-${status}`,
          mockPrincipal,
          testTenantId,
        );
        expect(found).not.toBeNull();
        expect(found!.processingStatus).toBe(status);
      }
    });

    it('should return correct count of deleted records', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);

      // Create multiple old completed records
      const messageIds: string[] = [];
      for (let i = 0; i < 3; i++) {
        const request: CreateEventLogProcessingRequest = {
          messageId: `cleanup-count-${i}`,
          correlationId: new UUID().attributes.value,
          tenantId: testTenantId.attributes.value,
          service: 'test-service',
          eventType: 'test.event',
        };

        messageIds.push(request.messageId);
        const created = await repository.create(request, mockPrincipal, testTenantId);

        await db
          .updateTable('event_log.event_log_processing')
          .set({
            processingStatus: 'completed',
            completedAt: oldDate,
          })
          .where('id', '=', created.id)
          .execute();
      }

      const deletedCount = await repository.cleanupOldRecords(5);

      expect(deletedCount).toBeGreaterThanOrEqual(3);
    });
  });
});
