import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RetentionPolicy } from '../../domain/entities/retention-policy.entity';
import type { EventLogDatabase } from '../database/database';
import { PgRetentionPolicyRepository } from './retention-policy.repo.pg';
import type { Principal } from '@intterra/authz';

describe('PgRetentionPolicyRepository', () => {
  let db: Kysely<EventLogDatabase>;
  let repository: PgRetentionPolicyRepository;

  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let testPgContainer: (typeof snapshot)['pgContainer'];

  const testUserId = new UUID();
  const testTenantId = new UUID();

  const testPrincipal: Principal = {
    authenticated: true,
    userId: testUserId,
    tenantId: testTenantId,
  };

  beforeAll(async () => {
    try {
      snapshot = await setupDatabaseSnapshot();
      testPgContainer = snapshot.pgContainer;
    } catch (error) {
      console.error('Failed to setup database container:', error);
      return;
    }
  }, 30000);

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
      repository = new PgRetentionPolicyRepository(db);
    }
  });

  describe('save - INSERT', () => {
    it('should create a retention policy with all fields', async () => {
      const policy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
          description: 'A test retention policy',
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: 90,
          legalBasis: 'legitimate_interests',
          appliesToServices: ['service-a'],
          appliesToEventTypes: ['user.created'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const result = await repository.save(policy, testPrincipal);

      expect(result.id).toBeDefined();
      expect(result.attributes.policyName).toBe('Test Policy');
      expect(result.attributes.retentionPeriodDays).toBe(365);
    });

    it('should create policy with null optionals', async () => {
      const policy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Minimal',
          description: null,
          retentionPeriodDays: 30,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
          autoDeleteEnabled: false,
          isDefault: false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const result = await repository.save(policy, testPrincipal);

      expect(result.attributes.description).toBeNull();
      expect(result.attributes.piiRetentionPeriodDays).toBeNull();
    });
  });

  describe('findById', () => {
    it('should find existing policy', async () => {
      const policy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Findable',
          description: null,
          retentionPeriodDays: 180,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const created = await repository.save(policy, testPrincipal);
      const result = await repository.findById(created.id, testTenantId);

      expect(result?.id.attributes.value).toBe(created.id.attributes.value);
    });

    it('should return null for non-existent', async () => {
      const result = await repository.findById(new UUID(), testTenantId);
      expect(result).toBeNull();
    });
  });

  describe('save - UPDATE', () => {
    it('should update fields', async () => {
      const policy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Original',
          description: null,
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
          autoDeleteEnabled: false,
          isDefault: false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const created = await repository.save(policy, testPrincipal);

      // Update using domain method
      created.updatePolicy({ policyName: 'Updated' }, testUserId);
      const result = await repository.save(created, testPrincipal);

      expect(result.attributes.policyName).toBe('Updated');
    });
  });
});
