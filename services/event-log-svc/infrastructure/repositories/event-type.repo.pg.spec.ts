import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EventLogDatabase } from '../database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgEventTypeRepository } from './event-type.repo.pg';

describe('PgEventTypeRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: PgEventTypeRepository;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

  const testUserId = new UUID();
  const testTenantId = new UUID();
  const otherTenantId = new UUID();
  const otherUserId = new UUID();

  beforeAll(async () => {
    try {
      snapshot = await setupDatabaseSnapshot();
      testPgContainer = snapshot.pgContainer;
    } catch (error) {
      console.error('Failed to setup database container:', error);
      // Skip tests if database setup fails
      return;
    }
  }, 30000); // 30 second timeout for container setup

  afterAll(async () => {
    await testPgContainer?.stop();
  });

  afterEach(async () => {
    await db?.destroy();
  });

  beforeEach(async () => {
    await testPgContainer?.restoreSnapshot();
    if (snapshot?.connectionConfig !== undefined && snapshot.connectionConfig !== null) {
      db = new Kysely<EventLogDatabase>({
        dialect: new PostgresDialect({
          pool: new Pool(snapshot.connectionConfig),
        }),
        plugins: [new CamelCasePlugin()],
      });
      repository = new PgEventTypeRepository(db);
    }
  });

  describe('create', () => {
    it('should create an event type', async () => {
      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.created',
        description: 'Test event type for creation',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const result = await repository.create(attributes, metadata);

      expect(result.id).toBeDefined();
      expect(result.attributes.tenantId.attributes.value).toBe(testTenantId.attributes.value);
      expect(result.attributes.service).toBe(attributes.service);
      expect(result.attributes.eventType).toBe(attributes.eventType);
      expect(result.attributes.description).toBe(attributes.description);
      expect(result.attributes.schemaVersion).toBe(attributes.schemaVersion);
      expect(result.attributes.isActive).toBe(true);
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

      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.with-schema',
        description: 'Test event type with schema',
        schemaVersion: '2.0',
        jsonSchema,
        isActive: true,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const result = await repository.create(attributes, metadata);

      expect(result.attributes.jsonSchema).toEqual(jsonSchema);
      expect(result.attributes.schemaVersion).toBe('2.0');
    });
  });

  describe('findById', () => {
    it('should find event type by id with tenant isolation', async () => {
      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.findable',
        description: 'Test event type for finding',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Find the event type
      const found = await repository.findById(created.id, testTenantId);

      expect(found).toBeDefined();
      expect(found!.id.attributes.value).toBe(created.id.attributes.value);
      expect(found!.attributes.tenantId.attributes.value).toBe(testTenantId.attributes.value);
      expect(found!.attributes.eventType).toBe(attributes.eventType);
    });

    it('should return null for non-existent event type', async () => {
      const result = await repository.findById(new UUID(), testTenantId);
      expect(result).toBeNull();
    });

    it('should enforce tenant isolation', async () => {
      const attributes = {
        tenantId: otherTenantId,
        service: 'test-service',
        eventType: 'test.isolated',
        description: 'Test event type for isolation',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: otherUserId,
        updatedBy: otherUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Try to find with different tenant - should return null
      const result = await repository.findById(created.id, testTenantId);
      expect(result).toBeNull();
    });

    it('should not return deleted event types', async () => {
      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.to-delete',
        description: 'Test event type for soft delete',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Manually mark as deleted
      await db
        .updateTable('event_log.event_types')
        .set({ isDeleted: true })
        .where('id', '=', created.id.attributes.value)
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
          attributes: {
            tenantId: testTenantId,
            service: 'service-1',
            eventType: 'service1.event1',
            description: 'Service 1 Event 1',
            schemaVersion: '1.0',
            isActive: true,
            jsonSchema: null,
          },
          metadata: {
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        },
        {
          attributes: {
            tenantId: testTenantId,
            service: 'service-2',
            eventType: 'service2.event1',
            description: 'Service 2 Event 1',
            schemaVersion: '1.0',
            isActive: true,
            jsonSchema: null,
          },
          metadata: {
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        },
        {
          attributes: {
            tenantId: testTenantId,
            service: 'service-1',
            eventType: 'service1.event2',
            description: 'Service 1 Event 2',
            schemaVersion: '2.0',
            isActive: true,
            jsonSchema: null,
          },
          metadata: {
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        },
      ];

      for (const eventType of eventTypes) {
        await repository.create(eventType.attributes, eventType.metadata);
      }
    });

    it('should find event types with basic criteria', async () => {
      const criteria = {
        tenantId: testTenantId,
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(3);
      expect(result.hasMore).toBe(false);
      expect(
        result.data.every(
          eventType => eventType.attributes.tenantId.attributes.value === testTenantId.attributes.value,
        ),
      ).toBe(true);
    });

    it('should filter by service', async () => {
      const criteria = {
        tenantId: testTenantId,
        service: 'service-1',
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.data.every(eventType => eventType.attributes.service === 'service-1')).toBe(true);
    });

    it('should filter by active status', async () => {
      // Deactivate one event type
      const allEventTypes = await repository.findMany({ tenantId: testTenantId, limit: 10 }, testTenantId);
      await repository.deactivate(allEventTypes.data[0].id, testTenantId, testUserId);

      const criteria = {
        tenantId: testTenantId,
        isActive: true,
        limit: 10,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.data.every(eventType => eventType.attributes.isActive === true)).toBe(true);
    });

    it('should handle pagination with limit', async () => {
      const criteria = {
        tenantId: testTenantId,
        limit: 2,
      };

      const result = await repository.findMany(criteria, testTenantId);

      expect(result.data).toHaveLength(2);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBeDefined();
    });
  });

  describe('update', () => {
    it('should update event type properties', async () => {
      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.updatable',
        description: 'Original description',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Update the event type
      const updates = {
        description: 'Updated description',
        schemaVersion: '2.0',
        jsonSchema: {
          type: 'object',
          properties: { test: { type: 'boolean' } },
        },
      };

      const updated = await repository.update(created.id, updates, testTenantId, testUserId);

      expect(updated.attributes.description).toBe(updates.description);
      expect(updated.attributes.schemaVersion).toBe(updates.schemaVersion);
      expect(updated.attributes.jsonSchema).toEqual(updates.jsonSchema);
      expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
      expect(updated.updatedBy.attributes.value).toBe(testUserId.attributes.value);
    });

    it('should enforce tenant isolation for updates', async () => {
      const attributes = {
        tenantId: otherTenantId,
        service: 'test-service',
        eventType: 'test.other-tenant',
        description: 'Other tenant event type',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: otherUserId,
        updatedBy: otherUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Try to update with different tenant - should throw error
      await expect(
        repository.update(created.id, { description: 'Hacked!' }, testTenantId, testUserId),
      ).rejects.toThrow();
    });
  });

  describe('deactivate', () => {
    it('should deactivate event type', async () => {
      const attributes = {
        tenantId: testTenantId,
        service: 'test-service',
        eventType: 'test.deactivatable',
        description: 'Event type to deactivate',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: testUserId,
        updatedBy: testUserId,
      };

      const created = await repository.create(attributes, metadata);
      expect(created.attributes.isActive).toBe(true);

      // Deactivate the event type
      await repository.deactivate(created.id, testTenantId, testUserId);

      // Verify it's deactivated
      const found = await repository.findById(created.id, testTenantId);
      expect(found!.attributes.isActive).toBe(false);
      expect(found!.updatedBy.attributes.value).toBe(testUserId.attributes.value);
    });

    it('should enforce tenant isolation for deactivation', async () => {
      const attributes = {
        tenantId: otherTenantId,
        service: 'test-service',
        eventType: 'test.protected',
        description: 'Protected event type',
        schemaVersion: '1.0',
        isActive: true,
        jsonSchema: null,
      };

      const metadata = {
        createdBy: otherUserId,
        updatedBy: otherUserId,
      };

      const created = await repository.create(attributes, metadata);

      // Try to deactivate with different tenant - should throw error
      await expect(repository.deactivate(created.id, testTenantId, testUserId)).rejects.toThrow();
    });
  });
});
