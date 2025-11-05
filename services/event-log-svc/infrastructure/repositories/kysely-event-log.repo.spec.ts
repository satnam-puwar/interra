import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EventLogDatabase } from '../database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { KyselyEventLogRepository } from './kysely-event-log.repo';

describe('KyselyEventLogRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: KyselyEventLogRepository;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

  const testUserId = new UUID();
  const testTenantId = new UUID();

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
    repository = new KyselyEventLogRepository(db);
  });

  describe('create', () => {
    it('should create an event log entry', async () => {
      const request = {
        userId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        eventData: { action: 'test', value: 42 },
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const result = await repository.create(request);

      expect(result.id).toBeDefined();
      expect(result.userId).toBe(request.userId);
      expect(result.tenantId).toBe(request.tenantId);
      expect(result.service).toBe(request.service);
      expect(result.eventType).toBe(request.eventType);
      expect(result.eventData).toEqual(request.eventData);
      expect(result.createdAt).toBeInstanceOf(Date);
    });

    it('should create event with optional fields', async () => {
      const request = {
        userId: new UUID().attributes.value,
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        eventData: { action: 'test' },
        correlationId: new UUID().attributes.value,
        sessionId: 'test-session',
        ipAddress: '192.168.1.1',
        userAgent: 'test-agent',
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const result = await repository.create(request);

      expect(result.correlationId).toBe(request.correlationId);
      expect(result.sessionId).toBe(request.sessionId);
      expect(result.ipAddress).toBe(request.ipAddress);
      expect(result.userAgent).toBe(request.userAgent);
    });

    it('should create event without eventData', async () => {
      const request = {
        userId: new UUID().attributes.value,
        tenantId: mockPrincipal.tenantId.attributes.value,
        service: 'identity-svc',
        eventType: 'user.logout',
        // No eventData
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const result = await repository.create(request);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.eventData).toBeUndefined();
      expect(result.eventType).toBe('user.logout');
    });
  });

  describe('findById', () => {
    it('should find event by id with tenant isolation', async () => {
      // Create test event
      const request = {
        userId: new UUID().attributes.value,
        tenantId: mockPrincipal.tenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        eventData: { test: true },
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const created = await repository.create(request);

      // Find the event
      const found = await repository.findById(created.id, mockPrincipal.tenantId);

      expect(found).toBeDefined();
      expect(found!.id).toBe(created.id);
      expect(found!.tenantId).toBe(mockPrincipal.tenantId.attributes.value);
    });

    it('should return null for non-existent event', async () => {
      const result = await repository.findById(new UUID().attributes.value, mockPrincipal.tenantId);
      expect(result).toBeNull();
    });

    it('should enforce tenant isolation', async () => {
      const otherTenantId = new UUID();
      const otherUserId = new UUID();

      // Create event with different tenant
      const request = {
        userId: otherUserId.attributes.value,
        tenantId: otherTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        eventData: { test: true },
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const created = await repository.create(request);

      // Try to find with different tenant - should return null
      const result = await repository.findById(created.id, mockPrincipal.tenantId);
      expect(result).toBeNull();
    });
  });

  describe('findMany', () => {
    beforeEach(async () => {
      // Create some test events
      const events = [
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-1',
          eventType: 'test.event1',
          eventData: { test: 1 },
          occurredAt: new Date('2025-01-01T10:00:00Z'),
          createdBy: 'test-service',
        },
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-2',
          eventType: 'test.event2',
          eventData: { test: 2 },
          occurredAt: new Date('2025-01-01T11:00:00Z'),
          createdBy: 'test-service',
        },
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-1',
          eventType: 'test.event3',
          eventData: { test: 3 },
          correlationId: new UUID().attributes.value,
          occurredAt: new Date('2025-01-01T12:00:00Z'),
          createdBy: 'test-service',
        },
      ];

      for (const event of events) {
        await repository.create(event);
      }
    });

    it('should find events with basic criteria', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        limit: 10,
        sortOrder: 'desc' as const,
      };

      const result = await repository.findMany(criteria, mockPrincipal.tenantId);

      expect(result.data).toHaveLength(3);
      expect(result.pagination.hasMore).toBe(false);
      expect(
        result.data.every(event => event.tenantId === mockPrincipal.tenantId.attributes.value),
      ).toBe(true);
    });

    it('should filter by service', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        service: 'service-1',
        limit: 10,
        sortOrder: 'desc' as const,
      };

      const result = await repository.findMany(criteria, mockPrincipal.tenantId);

      expect(result.data).toHaveLength(2);
      expect(result.data.every(event => event.service === 'service-1')).toBe(true);
    });

    it('should filter by event type', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        eventType: 'test.event1',
        limit: 10,
        sortOrder: 'desc' as const,
      };

      const result = await repository.findMany(criteria, mockPrincipal.tenantId);

      expect(result.data).toHaveLength(1);
      expect(result.data[0].eventType).toBe('test.event1');
    });

    it('should handle pagination with limit', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        limit: 2,
        sortOrder: 'desc' as const,
      };

      const result = await repository.findMany(criteria, mockPrincipal.tenantId);

      expect(result.data).toHaveLength(2);
      expect(result.pagination.hasMore).toBe(true);
      expect(result.pagination.nextCursor).toBeDefined();
    });
  });

  describe('aggregate', () => {
    beforeEach(async () => {
      // Create test events for aggregation
      const events = [
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-1',
          eventType: 'test.event1',
          eventData: {},
          occurredAt: new Date('2025-01-01T10:00:00Z'),
          createdBy: 'test-service',
        },
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-1',
          eventType: 'test.event2',
          eventData: {},
          occurredAt: new Date('2025-01-01T11:00:00Z'),
          createdBy: 'test-service',
        },
        {
          userId: new UUID().attributes.value,
          tenantId: mockPrincipal.tenantId.attributes.value,
          service: 'service-2',
          eventType: 'test.event1',
          eventData: {},
          occurredAt: new Date('2025-01-01T12:00:00Z'),
          createdBy: 'test-service',
        },
      ];

      for (const event of events) {
        await repository.create(event);
      }
    });

    it('should handle service summary aggregation', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        aggregationType: 'service_summary' as const,
        fromDate: new Date('2025-01-01T00:00:00Z'),
        toDate: new Date('2025-01-01T23:59:59Z'),
      };

      const result = await repository.aggregate(criteria, mockPrincipal.tenantId);

      expect(result.aggregationType).toBe('service_summary');
      expect(result.summary.totalEvents).toBe(3);
      expect(result.results[0].breakdown).toBeDefined();
      expect(result.results[0].breakdown!['service-1']).toBe(2);
      expect(result.results[0].breakdown!['service-2']).toBe(1);
    });

    it('should handle event type summary aggregation', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        aggregationType: 'event_type_summary' as const,
        fromDate: new Date('2025-01-01T00:00:00Z'),
        toDate: new Date('2025-01-01T23:59:59Z'),
      };

      const result = await repository.aggregate(criteria, mockPrincipal.tenantId);

      expect(result.aggregationType).toBe('event_type_summary');
      expect(result.summary.totalEvents).toBe(3);
      expect(result.results[0].breakdown!['test.event1']).toBe(2);
      expect(result.results[0].breakdown!['test.event2']).toBe(1);
    });

    it('should throw error for unsupported aggregation type', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        aggregationType: 'unsupported' as any,
        fromDate: new Date(),
        toDate: new Date(),
      };

      await expect(repository.aggregate(criteria, mockPrincipal.tenantId)).rejects.toThrow(
        'Unsupported aggregation type',
      );
    });
  });
});
