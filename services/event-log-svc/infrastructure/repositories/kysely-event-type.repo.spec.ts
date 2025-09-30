import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { KyselyEventTypeRepository } from './kysely-event-type.repo';
import type { EventLogDatabase } from '../database/database';
import type { Principal } from '@intterra/authz';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('KyselyEventTypeRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: KyselyEventTypeRepository;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

  const testUserId = new UUID();
  const testTenantId = new UUID();
  const otherTenantId = new UUID();
  const otherUserId = new UUID();

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    testPgContainer = snapshot.pgContainer;
  });

  afterAll(async () => {
    await testPgContainer.stop();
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
    repository = new KyselyEventTypeRepository(db);
  });

  describe('create', () => {
    it('should create an event type', async () => {
      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.created',
        description: 'Test event type for creation',
        schemaVersion: '1.0',
        createdBy: testUserId.attributes.value,
      };

      const result = await repository.create(request);

      expect(result.id).toBeDefined();
      expect(result.tenantId).toBe(request.tenantId);
      expect(result.service).toBe(request.service);
      expect(result.eventType).toBe(request.eventType);
      expect(result.description).toBe(request.description);
      expect(result.schemaVersion).toBe(request.schemaVersion);
      expect(result.isActive).toBe(true);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it('should create event type with json schema', async () => {
      const jsonSchema = {
        type: 'object',
        properties: {
          userId: { type: 'string', format: 'uuid' },
          action: { type: 'string' },
        },
        required: ['userId', 'action'],
      };

      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.with-schema',
        description: 'Test event type with schema',
        schemaVersion: '2.0',
        jsonSchema,
        createdBy: testUserId.attributes.value,
      };

      const result = await repository.create(request);

      expect(result.jsonSchema).toEqual(jsonSchema);
      expect(result.schemaVersion).toBe('2.0');
    });
  });

  describe('findById', () => {
    it('should find event type by id with tenant isolation', async () => {
      // Create test event type
      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.findable',
        description: 'Test event type for finding',
        schemaVersion: '1.0',
        createdBy: testUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Find the event type
      const found = await repository.findById(created.id, testTenantId);

      expect(found).toBeDefined();
      expect(found!.id).toBe(created.id);
      expect(found!.tenantId).toBe(testTenantId.attributes.value);
      expect(found!.eventType).toBe(request.eventType);
    });

    it('should return null for non-existent event type', async () => {
      const result = await repository.findById(new UUID(, testTenantId).attributes.value);
      expect(result).toBeNull();
    });

    it('should enforce tenant isolation', async () => {
      const otherTenantId = new UUID();
      const otherUserId = new UUID();
      const otherTenantPrincipal: Principal = {
        authenticated: true,
        userId: otherUserId.attributes.value,
        tenantId: otherTenantId.attributes.value,
      };

      // Create event type with different tenant
      const request = {
        tenantId: otherTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.isolated',
        description: 'Test event type for isolation',
        schemaVersion: '1.0',
        createdBy: otherUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Try to find with different tenant - should return null
      const result = await repository.findById(created.id, testTenantId);
      expect(result).toBeNull();
    });

    it('should not return deleted event types', async () => {
      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.to-delete',
        description: 'Test event type for soft delete',
        schemaVersion: '1.0',
        createdBy: testUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Manually mark as deleted
      await db
        .updateTable('event_log.event_types')
        .set({ isDeleted: true })
        .where('id', '=', created.id)
        .execute();

      // Should not find deleted event type
      const result = await repository.findById(created.id, testTenantId);
      expect(result).toBeNull();
    });
  });

  describe('findMany', () => {
    beforeEach(async () => {
      // Create some test event types
      const eventTypes = [
        {
          tenantId: testTenantId.attributes.value,
          service: 'service-1',
          eventType: 'service1.event1',
          description: 'Service 1 Event 1',
          schemaVersion: '1.0',
          createdBy: testUserId.attributes.value,
        },
        {
          tenantId: testTenantId.attributes.value,
          service: 'service-2',
          eventType: 'service2.event1',
          description: 'Service 2 Event 1',
          schemaVersion: '1.0',
          createdBy: testUserId.attributes.value,
        },
        {
          tenantId: testTenantId.attributes.value,
          service: 'service-1',
          eventType: 'service1.event2',
          description: 'Service 1 Event 2',
          schemaVersion: '2.0',
          createdBy: testUserId.attributes.value,
        },
      ];

      for (const eventType of eventTypes) {
        await repository.create(eventType);
      }
    });

    it('should find event types with basic criteria', async () => {
      const criteria = {
        tenantId: testTenantId.attributes.value,
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(3);
      expect(result.pagination.hasMore).toBe(false);
      expect(result.data.every(eventType => eventType.tenantId === testTenantId.attributes.value)).toBe(
        true,
      );
    });

    it('should filter by service', async () => {
      const criteria = {
        tenantId: testTenantId.attributes.value,
        service: 'service-1',
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.data.every(eventType => eventType.service === 'service-1')).toBe(true);
    });

    it('should filter by active status', async () => {
      // Deactivate one event type
      const allEventTypes = await repository.findMany(
        { tenantId: testTenantId.attributes.value, limit: 10 },
        mockPrincipal,
      );
      await repository.deactivate(allEventTypes.data[0].id);

      const criteria = {
        tenantId: testTenantId.attributes.value,
        isActive: true,
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.data.every(eventType => eventType.isActive === true)).toBe(true);
    });

    it('should handle pagination with limit', async () => {
      const criteria = {
        tenantId: testTenantId.attributes.value,
        limit: 2,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.pagination.hasMore).toBe(true);
      expect(result.pagination.nextCursor).toBeDefined();
    });
  });

  describe('update', () => {
    it('should update event type properties', async () => {
      // Create event type to update
      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.updatable',
        description: 'Original description',
        schemaVersion: '1.0',
        createdBy: testUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Update the event type
      const updates = {
        description: 'Updated description',
        schemaVersion: '2.0',
        jsonSchema: {
          type: 'object',
          properties: { test: { type: 'boolean' } },
        },
      };

      const updated = await repository.update(created.id, updates);

      expect(updated.description).toBe(updates.description);
      expect(updated.schemaVersion).toBe(updates.schemaVersion);
      expect(updated.jsonSchema).toEqual(updates.jsonSchema);
      expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
      expect(updated.updatedBy).toBe(testUserId.attributes.value);
    });

    it('should enforce tenant isolation for updates', async () => {
      const otherTenantId = new UUID();
      const otherUserId = new UUID();
      const otherTenantPrincipal: Principal = {
        authenticated: true,
        userId: otherUserId.attributes.value,
        tenantId: otherTenantId.attributes.value,
      };

      // Create event type with different tenant
      const request = {
        tenantId: otherTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.other-tenant',
        description: 'Other tenant event type',
        schemaVersion: '1.0',
        createdBy: otherUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Try to update with different tenant - should throw error
      await expect(
        repository.update(created.id, { description: 'Hacked!' }),
      ).rejects.toThrow();
    });
  });

  describe('deactivate', () => {
    it('should deactivate event type', async () => {
      // Create event type to deactivate
      const request = {
        tenantId: testTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.deactivatable',
        description: 'Event type to deactivate',
        schemaVersion: '1.0',
        createdBy: testUserId.attributes.value,
      };

      const created = await repository.create(request);
      expect(created.isActive).toBe(true);

      // Deactivate the event type
      await repository.deactivate(created.id);

      // Verify it's deactivated
      const found = await repository.findById(created.id, testTenantId);
      expect(found!.isActive).toBe(false);
      expect(found!.updatedBy).toBe(testUserId.attributes.value);
    });

    it('should enforce tenant isolation for deactivation', async () => {
      const otherTenantId = new UUID();
      const otherUserId = new UUID();
      const otherTenantPrincipal: Principal = {
        authenticated: true,
        userId: otherUserId.attributes.value,
        tenantId: otherTenantId.attributes.value,
      };

      // Create event type with different tenant
      const request = {
        tenantId: otherTenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.protected',
        description: 'Protected event type',
        schemaVersion: '1.0',
        createdBy: otherUserId.attributes.value,
      };

      const created = await repository.create(request);

      // Try to deactivate with different tenant - should throw error
      await expect(repository.deactivate(created.id)).rejects.toThrow();
    });
  });
});