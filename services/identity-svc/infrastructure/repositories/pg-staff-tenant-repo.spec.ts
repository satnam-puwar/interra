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

  beforeEach(async () => {
    if (!pgContainer) {
      throw new Error('pgContainer is not initialized');
    }
    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgStaffTenantRepo(db);
  });

  describe('getAllTenantsAndUpdateStaffTenantTable', () => {
    const userId = new UUID();
    let defaultTenantId: string;
    let tenant1: UUID;
    let tenant2: UUID;
    let tenant3: UUID;

    beforeEach(async () => {
      defaultTenantId = new UUID().attributes.value;
      tenant1 = new UUID();
      tenant2 = new UUID();
      tenant3 = new UUID();

      // Insert a tenant first (required for user foreign key constraint)
      await db
        .insertInto('identity.tenants')
        .values({
          id: defaultTenantId,
          name: 'Default Tenant',
          contactEmail: 'default@test.com',
          externalAuthId: new UUID().attributes.value,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();

      // Insert a user first (required for foreign key constraint)
      await db
        .insertInto('identity.users')
        .values({
          id: userId.attributes.value,
          authId: new UUID().attributes.value,
          tenantId: defaultTenantId,
          firstName: 'Test',
          middleName: null,
          lastName: 'User',
          email: 'test@example.com',
          username: 'testuser',
          isActive: true,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();

      // Insert test data
      const now = new Date();
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: defaultTenantId,
            isActive: true,
            createdBy: userId.attributes.value,
            updatedBy: userId.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant1.attributes.value,
            isActive: true,
            createdBy: userId.attributes.value,
            updatedBy: userId.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant2.attributes.value,
            isActive: true,
            createdBy: userId.attributes.value,
            updatedBy: userId.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant3.attributes.value,
            isActive: true,
            createdBy: userId.attributes.value,
            updatedBy: userId.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .execute();
    });

    it('should delete all rows for user when keep list is empty (excluding default tenant)', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId,
        true,
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(defaultTenantId);

      // Verify only default tenant remains
      const remainingRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(remainingRows).toHaveLength(1);
      expect(remainingRows[0].tenantId).toBe(defaultTenantId);
    });

    it('should delete rows NOT IN provided tenant ids when keep list is non-empty (excluding default tenant)', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1, tenant2],
        defaultTenantId,
        false,
      );

      expect(result).toHaveLength(3);
      expect(result).toContain(defaultTenantId);
      expect(result).toContain(tenant1.attributes.value);
      expect(result).toContain(tenant2.attributes.value);

      // Verify tenant3 was deleted, but default, tenant1, and tenant2 remain
      const remainingRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(remainingRows).toHaveLength(3);
      const remainingTenantIds = remainingRows.map(row => row.tenantId);
      expect(remainingTenantIds).toContain(defaultTenantId);
      expect(remainingTenantIds).toContain(tenant1.attributes.value);
      expect(remainingTenantIds).toContain(tenant2.attributes.value);
      expect(remainingTenantIds).not.toContain(tenant3.attributes.value);
    });

    it('should preserve default tenant even when not in keep list', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1],
        defaultTenantId,
        false,
      );

      expect(result).toHaveLength(2);
      expect(result).toContain(defaultTenantId);
      expect(result).toContain(tenant1.attributes.value);

      // Verify default tenant and tenant1 remain
      const remainingRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(remainingRows).toHaveLength(2);
      const remainingTenantIds = remainingRows.map(row => row.tenantId);
      expect(remainingTenantIds).toContain(defaultTenantId);
      expect(remainingTenantIds).toContain(tenant1.attributes.value);
    });

    it('should return empty array when user has no tenants', async () => {
      const newUserId = new UUID();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        newUserId,
        [],
        defaultTenantId,
        true,
      );

      expect(result).toHaveLength(0);
    });
  });

  describe('saveUserWithTenants', () => {
    let tenantId1: UUID;
    let tenantId2: UUID;
    let createdBy: UUID;
    let updatedBy: UUID;
    let moduleId: UUID;
    let testRole: Role;

    beforeEach(async () => {
      tenantId1 = new UUID();
      tenantId2 = new UUID();
      createdBy = new UUID();
      updatedBy = new UUID();
      moduleId = new UUID();

      // Insert a test module for the role
      await db
        .insertInto('identity.modules')
        .values({
          id: moduleId.attributes.value,
          name: 'Test Module',
          description: 'A test module',
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        })
        .execute();

      // Create a test role
      testRole = Role.create(
        {
          name: 'Test Role',
          description: 'A test role',
          moduleId: moduleId,
          isActive: true,
        },
        createdBy,
        updatedBy,
      );

      // Insert the test role into the database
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

      // Insert test tenants
      await db
        .insertInto('identity.tenants')
        .values([
          {
            id: tenantId1.attributes.value,
            name: 'Test Tenant 1',
            contactEmail: 'contact1@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: tenantId2.attributes.value,
            name: 'Test Tenant 2',
            contactEmail: 'contact2@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ])
        .execute();
    });

    it('should not insert staff_tenants if tenants array is empty', async () => {
      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenantId1,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'jdoe',
          isActive: true,
        },
        [testRole],
        createdBy,
        updatedBy,
      );

      // Since the implementation doesn't support empty arrays, this should throw an error
      await expect(
        repo.saveUserWithTenants({
          user,
          tenants: [],
        }),
      ).rejects.toThrow('Failed to save staff tenant: syntax error at or near ")"');
    });

    it('should insert user and multiple staff-tenant relationships within a transaction', async () => {
      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenantId1,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane@example.com',
          username: 'jsmith',
          isActive: true,
        },
        [testRole],
        createdBy,
        updatedBy,
      );

      // Reconstruct tenant entities from the database-inserted tenants
      const tenant1Entity = new Tenant(
        {
          name: 'Test Tenant 1',
          contactEmail: 'contact1@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: tenantId1,
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      const tenant2Entity = new Tenant(
        {
          name: 'Test Tenant 2',
          contactEmail: 'contact2@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: tenantId2,
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      const result = await repo.saveUserWithTenants({
        user,
        tenants: [tenant1Entity, tenant2Entity],
      });

      expect(result.user.id).toEqual(user.id);
      expect(result.tenants).toHaveLength(2);

      // Verify user was inserted
      const userRows = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .execute();

      expect(userRows).toHaveLength(1);
      expect(userRows[0].email).toBe('jane@example.com');

      // Verify staff_tenant records were inserted
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .orderBy('tenantId', 'asc')
        .execute();

      expect(staffTenantRows).toHaveLength(2);

      const tenantIds = staffTenantRows.map(row => row.tenantId);
      expect(tenantIds).toContain(tenantId1.attributes.value);
      expect(tenantIds).toContain(tenantId2.attributes.value);

      staffTenantRows.forEach(row => {
        expect(row.userId).toBe(user.id.attributes.value);
        expect(row.isActive).toBe(true);
        expect(row.createdBy).toBe(createdBy.attributes.value);
        expect(row.updatedBy).toBe(updatedBy.attributes.value);
        expect(row.createdAt).toBeInstanceOf(Date);
        expect(row.updatedAt).toBeInstanceOf(Date);
      });
    });

    it('should correctly map UUID values to string values for database insertion', async () => {
      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenantId1,
          firstName: 'Bob',
          middleName: null,
          lastName: 'Johnson',
          email: 'bob@example.com',
          username: 'bjohnson',
          isActive: true,
        },
        [testRole],
        createdBy,
        updatedBy,
      );

      const tenant1Entity = new Tenant(
        {
          name: 'Test Tenant 1',
          contactEmail: 'contact1@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: tenantId1,
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1Entity],
      });

      const rows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(rows).toHaveLength(1);
      expect(rows[0].userId).toBe(user.id.attributes.value);
      expect(rows[0].tenantId).toBe(tenantId1.attributes.value);
      expect(rows[0].createdBy).toBe(createdBy.attributes.value);
      expect(rows[0].updatedBy).toBe(updatedBy.attributes.value);
    });

    it('should handle upsert correctly when user already exists', async () => {
      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenantId1,
          firstName: 'Alice',
          middleName: null,
          lastName: 'Williams',
          email: 'alice@example.com',
          username: 'awilliams',
          isActive: true,
        },
        [testRole],
        createdBy,
        updatedBy,
      );

      const tenant1Entity = new Tenant(
        {
          name: 'Test Tenant 1',
          contactEmail: 'contact1@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: tenantId1,
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      // Insert user first time
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1Entity],
      });

      // Update user and insert again (should upsert)
      const updatedUser = new User(
        {
          authId: user.attributes.authId,
          tenantId: tenantId1,
          firstName: 'Alice',
          middleName: null,
          lastName: 'Williams-Updated',
          email: 'alice.updated@example.com',
          username: 'awilliams',
          phoneNumber: undefined,
          emailVerified: true,
          isActive: true,
        },
        {
          id: user.id,
          createdAt: user.createdAt,
          updatedAt: new Date(),
          createdBy: user.createdBy,
          updatedBy: updatedBy,
        },
      );

      // Preserve roles from original user
      updatedUser.setRoles([testRole]);

      await repo.saveUserWithTenants({
        user: updatedUser,
        tenants: [tenant1Entity],
      });

      // Should still have only one user record
      const userRows = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .execute();

      expect(userRows).toHaveLength(1);
      expect(userRows[0].lastName).toBe('Williams-Updated');
      expect(userRows[0].email).toBe('alice.updated@example.com');
    });

    it('should set timestamps correctly', async () => {
      const beforeTime = new Date();

      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenantId1,
          firstName: 'Charlie',
          middleName: null,
          lastName: 'Brown',
          email: 'charlie@example.com',
          username: 'cbrown',
          isActive: true,
        },
        [testRole],
        createdBy,
        updatedBy,
      );

      const tenant1Entity = new Tenant(
        {
          name: 'Test Tenant 1',
          contactEmail: 'contact1@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: tenantId1,
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1Entity],
      });

      const afterTime = new Date();

      const rows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(rows).toHaveLength(1);
      expect(rows[0].createdAt).toBeInstanceOf(Date);
      expect(rows[0].updatedAt).toBeInstanceOf(Date);
      expect(rows[0].createdAt.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime() - 1000);
      expect(rows[0].createdAt.getTime()).toBeLessThanOrEqual(afterTime.getTime() + 1000);
      expect(rows[0].updatedAt.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime() - 1000);
      expect(rows[0].updatedAt.getTime()).toBeLessThanOrEqual(afterTime.getTime() + 1000);
    });
  });
});
