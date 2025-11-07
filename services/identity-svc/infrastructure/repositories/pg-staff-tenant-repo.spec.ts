import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { PgStaffTenantRepo } from './pg-staff-tenant-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { User } from '@domain/entities/user';
import { Tenant } from '@domain/entities/tenant';
import { Role } from '@domain/entities/role';

describe('PgStaffTenantRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgStaffTenantRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  // Common test fixtures
  let testModuleId: UUID;
  let testRole: Role;
  let createdBy: UUID;
  let updatedBy: UUID;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  afterAll(async () => {
    if (pgContainer) {
      await pgContainer.stop();
    }
  });

  afterEach(async () => {
    await db.destroy();
  });

  it('throws when upsert returns no row (unexpected)', async () => {
    mockDb._fns.executeTakeFirst.mockResolvedValueOnce(undefined);
    const input = buildInput(userId, tenantId);
    await expect(repo.save(input, new UUID(actorId))).rejects.toThrow('Failed to save staff tenant');
  });
});

    // Insert test role
    await db
      .insertInto('identity.roles')
      .values({
        id: testRole.id.attributes.value,
        name: testRole.attributes.name,
        description: testRole.attributes.description,
        moduleId: testRole.attributes.moduleId.attributes.value,
        isActive: testRole.attributes.isActive,
        createdBy: createdBy.attributes.value,
        updatedBy: updatedBy.attributes.value,
      })
      .execute();
  });

  it('deletes all rows for user when keep list is empty (excluding default tenant)', async () => {
    const keep1 = new UUID().attributes.value;
    const keep2 = new UUID().attributes.value;
    mockDb._sel.setRows([{ id: keep1 }, { id: keep2 }]);
    const result = await repo.getAllTenantsAndUpdateStaffTenantTable(userId, [], defaultTenantId, true);

      const secondResult = await repo.save(updateInput, updatedBy);

      expect(secondResult.attributes.userId.attributes.value).toBe(userId.attributes.value);
      expect(secondResult.attributes.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(secondResult.attributes.isActive).toBe(false);
      expect(secondResult.updatedBy.attributes.value).toBe(updatedBy.attributes.value);

      // Verify only one record exists
      const records = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      expect(records).toHaveLength(1);
    });

    it('should set timestamps correctly on creation', async () => {
      const beforeTime = new Date();

      const input = {
        userId,
        tenantId,
        isActive: true,
      };

      const result = await repo.save(input, createdBy);

      const afterTime = new Date();

      expect(result.createdAt.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime() - 1000);
      expect(result.createdAt.getTime()).toBeLessThanOrEqual(afterTime.getTime() + 1000);
      expect(result.updatedAt.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime() - 1000);
      expect(result.updatedAt.getTime()).toBeLessThanOrEqual(afterTime.getTime() + 1000);
    });
  });

  describe('getAllTenantsAndUpdateStaffTenantTable', () => {
    let userId: UUID;
    let defaultTenantId: string;
    let tenant1: UUID;
    let tenant2: UUID;
    let tenant3: UUID;
    let tenant4: UUID;

    await repo.getAllTenantsAndUpdateStaffTenantTable(userId, [keep1, keep2], defaultTenantId, false);

      expect(staffTenantRows).toHaveLength(0);
    });
  });
});
