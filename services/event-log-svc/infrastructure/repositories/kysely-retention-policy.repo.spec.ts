import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
} from '../../domain/entities/retention-policy.entity';
import type { EventLogDatabase } from '../../infrastructure/database/database';
import { KyselyRetentionPolicyRepository } from '../../infrastructure/repositories/kysely-retention-policy.repo';

describe('KyselyRetentionPolicyRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: KyselyRetentionPolicyRepository;
  let testTenantId: UUID;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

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

  beforeEach(async () => {
    await testPgContainer?.restoreSnapshot();
    if (snapshot?.connectionConfig !== undefined && snapshot.connectionConfig !== null) {
      db = new Kysely<EventLogDatabase>({
        dialect: new PostgresDialect({
          pool: new Pool(snapshot.connectionConfig),
        }),
        plugins: [new CamelCasePlugin()],
      });
      repository = new KyselyRetentionPolicyRepository(db);
      testTenantId = new UUID();
    }
  });

  afterEach(async () => {
    await db?.destroy();
  });

  describe('create', () => {
    it('should create a new retention policy with all fields', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Test Policy',
        description: 'A comprehensive test retention policy',
        retentionPeriodDays: 365,
        piiRetentionPeriodDays: 90,
        legalBasis: 'legitimate_interests',
        appliesToServices: ['service-a', 'service-b'],
        appliesToEventTypes: ['user.created', 'user.updated'],
        autoDeleteEnabled: true,
        isDefault: false,
        createdBy: 'test-user-123',
      };

      // Act
      const result = await repository.create(request);

      // Assert
      expect(result).toMatchObject({
        tenantId: testTenantId.attributes.value,
        policyName: 'Test Policy',
        description: 'A comprehensive test retention policy',
        retentionPeriodDays: 365,
        piiRetentionPeriodDays: 90,
        legalBasis: 'legitimate_interests',
        appliesToServices: ['service-a', 'service-b'],
        appliesToEventTypes: ['user.created', 'user.updated'],
        autoDeleteEnabled: true,
        isDefault: false,
        isActive: true,
        createdBy: 'test-user-123',
        isDeleted: false,
      });

      expect(result.id).toBeDefined();
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it('should create a minimal retention policy with defaults', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Minimal Policy',
        retentionPeriodDays: 30,
        createdBy: 'test-user-123',
      };

      // Act
      const result = await repository.create(request);

      // Assert
      expect(result).toMatchObject({
        tenantId: testTenantId.attributes.value,
        policyName: 'Minimal Policy',
        retentionPeriodDays: 30,
        isActive: true,
        isDefault: false,
        autoDeleteEnabled: true, // Default is true in implementation
        isDeleted: false,
      });

      expect(result.description).toBeUndefined();
      expect(result.piiRetentionPeriodDays).toBeUndefined();
      expect(result.legalBasis).toBeUndefined();
      expect(result.appliesToServices).toBeUndefined();
      expect(result.appliesToEventTypes).toBeUndefined();
    });
  });

  describe('findById', () => {
    it('should find an existing retention policy by ID', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Findable Policy',
        retentionPeriodDays: 180,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      const result = await repository.findById(created.id, testTenantId);

      // Assert
      expect(result).toMatchObject(created);
    });

    it('should return null for non-existent policy', async () => {
      // Arrange
      const nonExistentId = '550e8400-e29b-41d4-a716-446655440000';

      // Act
      const result = await repository.findById(nonExistentId, testTenantId);

      // Assert
      expect(result).toBeNull();
    });

    it('should return null for policy from different tenant', async () => {
      // Arrange
      const otherTenantId = new UUID();
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Other Tenant Policy',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      const result = await repository.findById(created.id, otherTenantId);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe('findMany', () => {
    beforeEach(async () => {
      // Clean up any existing test data
      await db
        .deleteFrom('event_log.retention_policies')
        .where('tenantId', '=', testTenantId.attributes.value)
        .execute();

      // Create multiple policies for search testing
      const policies: CreateRetentionPolicyRequest[] = [
        {
          tenantId: testTenantId.attributes.value,
          policyName: 'Alpha Policy',
          retentionPeriodDays: 30,
          legalBasis: 'consent',
          createdBy: 'user-1',
        },
        {
          tenantId: testTenantId.attributes.value,
          policyName: 'Beta Policy',
          retentionPeriodDays: 90,
          legalBasis: 'legitimate_interests',
          isDefault: true,
          createdBy: 'user-2',
        },
        {
          tenantId: testTenantId.attributes.value,
          policyName: 'Gamma Policy',
          retentionPeriodDays: 365,
          legalBasis: 'contract',
          createdBy: 'user-3',
        },
      ];

      for (const policy of policies) {
        await repository.create(policy);
      }
    });

    it('should find policies by name', async () => {
      // Act
      const result = await repository.findMany({ policyName: 'Alpha' }, testTenantId);

      // Assert
      expect(result.items).toHaveLength(1);
      expect(result.items[0].policyName).toBe('Alpha Policy');
      expect(Number(result.totalCount)).toBeGreaterThanOrEqual(1);
      expect(result.hasNextPage).toBe(false);
    });

    it('should filter by legal basis', async () => {
      // Act
      const result = await repository.findMany({ legalBasis: 'consent' }, testTenantId);

      // Assert
      expect(result.items).toHaveLength(1);
      expect(result.items[0].legalBasis).toBe('consent');
    });

    it('should filter by isDefault status', async () => {
      // Act
      const result = await repository.findMany({ isDefault: true }, testTenantId);

      // Assert
      expect(result.items).toHaveLength(1);
      expect(result.items[0].isDefault).toBe(true);
    });

    it('should filter by isActive status', async () => {
      // First deactivate a policy
      const policies = await repository.findMany({}, testTenantId);
      if (policies.items.length > 0) {
        await repository.deactivate(policies.items[0].id, testTenantId, 'user-1');
      }

      // Act
      const result = await repository.findMany({ isActive: false }, testTenantId);

      // Assert
      expect(result.items.length).toBeGreaterThanOrEqual(1);
      expect(result.items.some(p => p.isActive === false)).toBe(true);
    });

    it('should support pagination with limit', async () => {
      // Act
      const result = await repository.findMany({ limit: 2 }, testTenantId);

      // Assert
      expect(result.items.length).toBeLessThanOrEqual(2);
      expect(Number(result.totalCount)).toBeGreaterThanOrEqual(2);
      if (Number(result.totalCount) > 2) {
        expect(result.hasNextPage).toBe(true);
        expect(result.nextCursor).toBeDefined();
      }
    });

    it('should support cursor-based pagination', async () => {
      // Arrange - Get first page
      const firstPage = await repository.findMany({ limit: 1 }, testTenantId);

      // Act - Get second page using cursor if available
      if (
        firstPage.nextCursor !== undefined &&
        firstPage.nextCursor !== null &&
        firstPage.nextCursor !== ''
      ) {
        const secondPage = await repository.findMany(
          {
            limit: 1,
            cursor: firstPage.nextCursor,
          },
          testTenantId,
        );

        // Assert
        expect(firstPage.items).toHaveLength(1);
        expect(secondPage.items).toHaveLength(1);
        expect(firstPage.items[0].id).not.toBe(secondPage.items[0].id);
      } else {
        // If no cursor, there's only one page
        expect(firstPage.hasNextPage).toBe(false);
      }
    });

    it('should return empty results for non-existent tenant', async () => {
      // Arrange
      const otherTenantId = new UUID();

      // Act
      const result = await repository.findMany({}, otherTenantId);

      // Assert
      expect(result.items).toHaveLength(0);
      expect(Number(result.totalCount)).toBe(0);
      expect(result.hasNextPage).toBe(false);
    });
  });

  describe('findDefaultPolicy', () => {
    it('should find the default policy for a tenant', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Default Policy',
        retentionPeriodDays: 365,
        isDefault: true,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      const result = await repository.findDefaultPolicy(testTenantId);

      // Assert
      expect(result).not.toBeNull();
      expect(result?.id).toBe(created.id);
      expect(result?.isDefault).toBe(true);
    });

    it('should return null when no default policy exists', async () => {
      // Act
      const result = await repository.findDefaultPolicy(new UUID());

      // Assert
      expect(result).toBeNull();
    });
  });

  describe('findApplicablePolicy', () => {
    it('should find policy applicable to specific service and event type', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Service Specific Policy',
        retentionPeriodDays: 180,
        appliesToServices: ['identity-svc'],
        appliesToEventTypes: ['user.created'],
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      const result = await repository.findApplicablePolicy(
        testTenantId,
        'identity-svc',
        'user.created',
      );

      // Assert
      expect(result).not.toBeNull();
      expect(result?.id).toBe(created.id);
    });

    it('should find default policy when no specific policy matches', async () => {
      // Arrange - Create a default policy
      const defaultRequest: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Default Policy',
        retentionPeriodDays: 365,
        isDefault: true,
        createdBy: 'test-user-123',
      };

      const defaultPolicy = await repository.create(defaultRequest);

      // Act
      const result = await repository.findApplicablePolicy(
        testTenantId,
        'unknown-service',
        'unknown.event',
      );

      // Assert
      expect(result).not.toBeNull();
      expect(result?.id).toBe(defaultPolicy.id);
      expect(result?.isDefault).toBe(true);
    });
  });

  describe('update', () => {
    it('should update retention policy fields', async () => {
      // Arrange
      const createRequest: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Updatable Policy',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(createRequest);

      const updateRequest: UpdateRetentionPolicyRequest = {
        policyName: 'Updated Policy Name',
        description: 'Now with a description',
        retentionPeriodDays: 180,
        piiRetentionPeriodDays: 60,
        legalBasis: 'consent',
        autoDeleteEnabled: true,
        updatedBy: 'test-user-456',
      };

      // Act
      const result = await repository.update(created.id, updateRequest, testTenantId);

      // Assert
      expect(result.id).toBe(created.id);
      expect(result.tenantId).toBe(created.tenantId);
      expect(result.policyName).toBe('Updated Policy Name');
      expect(result.description).toBe('Now with a description');
      expect(result.retentionPeriodDays).toBe(180);
      expect(result.piiRetentionPeriodDays).toBe(60);
      expect(result.legalBasis).toBe('consent');
      expect(result.autoDeleteEnabled).toBe(true);
      expect(result.updatedBy).toBe('test-user-456');
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());

      expect(result.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
    });

    it('should only update provided fields', async () => {
      // Arrange
      const createRequest: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Partial Update Policy',
        description: 'Original description',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(createRequest);

      const updateRequest: UpdateRetentionPolicyRequest = {
        policyName: 'New Name Only',
        updatedBy: 'test-user-456',
      };

      // Act
      const result = await repository.update(created.id, updateRequest, testTenantId);

      // Assert
      expect(result.policyName).toBe('New Name Only');
      expect(result.description).toBe('Original description'); // Should remain unchanged
      expect(result.retentionPeriodDays).toBe(90); // Should remain unchanged
    });
  });

  describe('setAsDefault', () => {
    it('should set a policy as default and unset others', async () => {
      const userId = new UUID();

      // Arrange
      const policy1Request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Policy 1',
        retentionPeriodDays: 90,
        isDefault: true,
        createdBy: userId.attributes.value,
      };

      const policy2Request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Policy 2',
        retentionPeriodDays: 180,
        createdBy: userId.attributes.value,
      };

      const policy1 = await repository.create(policy1Request);
      const policy2 = await repository.create(policy2Request);

      // Act - Set policy2 as default
      await repository.setAsDefault(policy2.id, testTenantId, userId.attributes.value);

      // Assert
      const updatedPolicy1 = await repository.findById(policy1.id, testTenantId);
      const updatedPolicy2 = await repository.findById(policy2.id, testTenantId);

      expect(updatedPolicy1?.isDefault).toBe(false);
      expect(updatedPolicy2?.isDefault).toBe(true);
    });
  });

  describe('deactivate', () => {
    it('should deactivate a retention policy', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Active Policy',
        retentionPeriodDays: 90,
        isDefault: true,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      await repository.deactivate(created.id, testTenantId, 'test-user-123');

      // Assert
      const result = await repository.findById(created.id, testTenantId);
      expect(result?.isActive).toBe(false);
      expect(result?.isDefault).toBe(false); // Should also unset default
    });
  });

  describe('softDelete', () => {
    it('should soft delete a retention policy', async () => {
      // Arrange
      const request: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Deletable Policy',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const created = await repository.create(request);

      // Act
      await repository.softDelete(created.id, testTenantId, 'test-user-123');

      // Assert
      const result = await repository.findById(created.id, testTenantId);
      expect(result).toBeNull(); // Should not be found due to soft delete filter
    });

    it('should not affect policies from other tenants', async () => {
      // Arrange
      const otherTenantId = new UUID();
      const request1: CreateRetentionPolicyRequest = {
        tenantId: testTenantId.attributes.value,
        policyName: 'Policy 1',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const request2: CreateRetentionPolicyRequest = {
        tenantId: otherTenantId.attributes.value,
        policyName: 'Policy 2',
        retentionPeriodDays: 90,
        createdBy: 'test-user-123',
      };

      const policy1 = await repository.create(request1);
      const policy2 = await repository.create(request2);

      // Act
      await repository.softDelete(policy1.id, testTenantId, 'test-user-123');

      // Assert
      const deletedPolicy = await repository.findById(policy1.id, testTenantId);
      const otherPolicy = await repository.findById(policy2.id, otherTenantId);

      expect(deletedPolicy).toBeNull();
      expect(otherPolicy).not.toBeNull();
    });
  });
});
