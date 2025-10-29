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

    // Initialize common test data
    testModuleId = new UUID();
    createdBy = new UUID();
    updatedBy = new UUID();

    // Insert test module
    await db
      .insertInto('identity.modules')
      .values({
        id: testModuleId.attributes.value,
        name: 'Test Module',
        description: 'A test module for staff tenant tests',
        isActive: true,
        createdBy: createdBy.attributes.value,
        updatedBy: updatedBy.attributes.value,
      })
      .execute();

    // Create test role
    testRole = Role.create(
      {
        name: 'Test Role',
        description: 'A test role for staff tenant tests',
        moduleId: testModuleId,
        isActive: true,
      },
      createdBy,
      updatedBy,
    );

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

  /**
   * Helper function to create and insert a tenant
   */
  const createTestTenant = async (
    name: string,
    email: string,
    tenantId?: UUID,
  ): Promise<{ entity: Tenant; id: UUID }> => {
    const id = tenantId ?? new UUID();
    const externalAuthId = new UUID();

    await db
      .insertInto('identity.tenants')
      .values({
        id: id.attributes.value,
        name,
        contactEmail: email,
        externalAuthId: externalAuthId.attributes.value,
        createdBy: createdBy.attributes.value,
        updatedBy: updatedBy.attributes.value,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();

    const entity = new Tenant(
      {
        name,
        contactEmail: email,
        contactNumber: null,
        address: null,
        isActive: true,
        isPublic: false,
        externalAuthId,
      },
      {
        id,
        createdBy,
        updatedBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    return { entity, id };
  };

  /**
   * Helper function to create a test user entity
   */
  const createTestUser = (
    tenantId: UUID,
    firstName: string,
    lastName: string,
    email: string,
    username: string,
  ): User => {
    return User.create(
      {
        authId: new UUID(),
        tenantId,
        firstName,
        middleName: null,
        lastName,
        email,
        username,
        isActive: true,
      },
      [testRole],
      createdBy,
      updatedBy,
    );
  };

  describe('save', () => {
    let tenantId: UUID;
    let userId: UUID;

    beforeEach(async () => {
      tenantId = new UUID();
      userId = new UUID();

      // Create tenant and user for the tests
      await createTestTenant('Test Tenant', 'tenant@test.com', tenantId);

      await db
        .insertInto('identity.users')
        .values({
          id: userId.attributes.value,
          authId: new UUID().attributes.value,
          tenantId: tenantId.attributes.value,
          firstName: 'Test',
          middleName: null,
          lastName: 'User',
          email: 'testuser@example.com',
          username: 'testuser',
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();
    });

    it('should create a new staff tenant assignment', async () => {
      const input = {
        userId,
        tenantId,
        isActive: true,
      };

      const result = await repo.save(input, createdBy);

      expect(result).toBeDefined();
      expect(result.id).toBeInstanceOf(UUID);
      expect(result.attributes.userId.attributes.value).toBe(userId.attributes.value);
      expect(result.attributes.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(result.attributes.isActive).toBe(true);
      expect(result.createdBy.attributes.value).toBe(createdBy.attributes.value);
      expect(result.updatedBy.attributes.value).toBe(createdBy.attributes.value);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
    });

    it('should update existing staff tenant assignment on conflict', async () => {
      const input = {
        userId,
        tenantId,
        isActive: true,
      };

      // First insert
      const firstResult = await repo.save(input, createdBy);
      expect(firstResult.attributes.isActive).toBe(true);

      // Update with different isActive status
      const updateInput = {
        userId,
        tenantId,
        isActive: false,
      };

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

    beforeEach(async () => {
      userId = new UUID();
      defaultTenantId = new UUID().attributes.value;
      tenant1 = new UUID();
      tenant2 = new UUID();
      tenant3 = new UUID();
      tenant4 = new UUID();

      // Create tenants
      await db
        .insertInto('identity.tenants')
        .values([
          {
            id: defaultTenantId,
            name: 'Default Tenant',
            contactEmail: 'default@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: tenant1.attributes.value,
            name: 'Tenant 1',
            contactEmail: 'tenant1@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: tenant2.attributes.value,
            name: 'Tenant 2',
            contactEmail: 'tenant2@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: tenant3.attributes.value,
            name: 'Tenant 3',
            contactEmail: 'tenant3@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: tenant4.attributes.value,
            name: 'Tenant 4',
            contactEmail: 'tenant4@test.com',
            externalAuthId: new UUID().attributes.value,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ])
        .execute();

      // Create user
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
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .execute();

      // Create initial staff tenant assignments
      const now = new Date();
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: defaultTenantId,
            isActive: true,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant1.attributes.value,
            isActive: true,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant2.attributes.value,
            isActive: true,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant3.attributes.value,
            isActive: true,
            createdBy: createdBy.attributes.value,
            updatedBy: updatedBy.attributes.value,
            createdAt: now,
            updatedAt: now,
          },
        ])
        .execute();
    });

    it('should fetch all non-default tenants when assignAll is true and tenants list is empty', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId,
        true,
      );

      // Should return all tenant IDs except default (could be more if other tests created tenants)
      expect(result.length).toBeGreaterThanOrEqual(4);
      expect(result).toContain(tenant1.attributes.value);
      expect(result).toContain(tenant2.attributes.value);
      expect(result).toContain(tenant3.attributes.value);
      expect(result).toContain(tenant4.attributes.value);
      expect(result).not.toContain(defaultTenantId);

      // Default tenant should still exist in staff_tenants
      const defaultTenantRecord = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', defaultTenantId)
        .executeTakeFirst();

      expect(defaultTenantRecord).toBeDefined();
    });

    it('should keep only specified tenants and delete others (excluding default)', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1, tenant2],
        defaultTenantId,
        false,
      );

      expect(result).toHaveLength(2);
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

      expect(result).toHaveLength(1);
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
      expect(remainingTenantIds).not.toContain(tenant2.attributes.value);
      expect(remainingTenantIds).not.toContain(tenant3.attributes.value);
    });

    it('should delete all non-default tenants when empty keep list and assignAll is false', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId,
        false,
      );

      expect(result).toHaveLength(0);

      // Only default tenant should remain
      const remainingRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(remainingRows).toHaveLength(1);
      expect(remainingRows[0].tenantId).toBe(defaultTenantId);
    });

    it('should return all non-default tenants when assignAll is true and user has no existing tenant assignments', async () => {
      const newUserId = new UUID();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        newUserId,
        [],
        defaultTenantId,
        true,
      );

      // Should return all non-default tenants (at least the 4 we seeded: tenant1, tenant2, tenant3, tenant4)
      // May include more if other describe blocks created additional tenants
      expect(result.length).toBeGreaterThanOrEqual(4);
      expect(result).toContain(tenant1.attributes.value);
      expect(result).toContain(tenant2.attributes.value);
      expect(result).toContain(tenant3.attributes.value);
      expect(result).toContain(tenant4.attributes.value);
      expect(result).not.toContain(defaultTenantId);
    });

    it('should handle single tenant in keep list correctly', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant2],
        defaultTenantId,
        false,
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(tenant2.attributes.value);

      const remainingRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(remainingRows).toHaveLength(2); // default + tenant2
      const remainingTenantIds = remainingRows.map(row => row.tenantId);
      expect(remainingTenantIds).toContain(defaultTenantId);
      expect(remainingTenantIds).toContain(tenant2.attributes.value);
    });
  });

  describe('saveUserWithTenants', () => {
    let tenant1: { entity: Tenant; id: UUID };
    let tenant2: { entity: Tenant; id: UUID };
    let tenant3: { entity: Tenant; id: UUID };

    beforeEach(async () => {
      // Create test tenants
      tenant1 = await createTestTenant('Tenant 1', 'tenant1@test.com');
      tenant2 = await createTestTenant('Tenant 2', 'tenant2@test.com');
      tenant3 = await createTestTenant('Tenant 3', 'tenant3@test.com');
    });

    it('should successfully insert user and staff tenant relationships within a transaction', async () => {
      const user = createTestUser(tenant1.id, 'Jane', 'Smith', 'jane@example.com', 'jsmith');

      const result = await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity, tenant2.entity],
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
      expect(userRows[0].firstName).toBe('Jane');
      expect(userRows[0].lastName).toBe('Smith');

      // Verify staff_tenant records were inserted
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .orderBy('tenantId', 'asc')
        .execute();

      expect(staffTenantRows).toHaveLength(2);

      const tenantIds = staffTenantRows.map(row => row.tenantId);
      expect(tenantIds).toContain(tenant1.id.attributes.value);
      expect(tenantIds).toContain(tenant2.id.attributes.value);

      staffTenantRows.forEach(row => {
        expect(row.userId).toBe(user.id.attributes.value);
        expect(row.isActive).toBe(true);
        expect(row.createdBy).toBe(createdBy.attributes.value);
        expect(row.updatedBy).toBe(updatedBy.attributes.value);
        expect(row.createdAt).toBeInstanceOf(Date);
        expect(row.updatedAt).toBeInstanceOf(Date);
      });

      // Verify user_roles were inserted
      const userRoleRows = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoleRows).toHaveLength(1);
      expect(userRoleRows[0].roleId).toBe(testRole.id.attributes.value);
    });

    it('should handle upsert correctly when user already exists', async () => {
      const user = createTestUser(
        tenant1.id,
        'Alice',
        'Williams',
        'alice@example.com',
        'awilliams',
      );

      // Insert user first time
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      // Update user and insert again (should upsert)
      const updatedUser = new User(
        {
          authId: user.attributes.authId,
          tenantId: tenant1.id,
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
        tenants: [tenant1.entity, tenant2.entity],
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

      // Should now have two staff tenant records
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenantRows).toHaveLength(2);
    });

    it('should correctly map UUID values to string values for database insertion', async () => {
      const user = createTestUser(tenant1.id, 'Bob', 'Johnson', 'bob@example.com', 'bjohnson');

      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      const rows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(rows).toHaveLength(1);
      expect(rows[0].userId).toBe(user.id.attributes.value);
      expect(rows[0].tenantId).toBe(tenant1.id.attributes.value);
      expect(rows[0].createdBy).toBe(createdBy.attributes.value);
      expect(rows[0].updatedBy).toBe(updatedBy.attributes.value);
    });

    it('should set timestamps correctly for all inserted records', async () => {
      const beforeTime = new Date();

      const user = createTestUser(tenant1.id, 'Charlie', 'Brown', 'charlie@example.com', 'cbrown');

      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      const afterTime = new Date();

      // Check staff_tenant timestamps
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenantRows).toHaveLength(1);
      expect(staffTenantRows[0].createdAt).toBeInstanceOf(Date);
      expect(staffTenantRows[0].updatedAt).toBeInstanceOf(Date);
      expect(staffTenantRows[0].createdAt.getTime()).toBeGreaterThanOrEqual(
        beforeTime.getTime() - 1000,
      );
      expect(staffTenantRows[0].createdAt.getTime()).toBeLessThanOrEqual(
        afterTime.getTime() + 1000,
      );
      expect(staffTenantRows[0].updatedAt.getTime()).toBeGreaterThanOrEqual(
        beforeTime.getTime() - 1000,
      );
      expect(staffTenantRows[0].updatedAt.getTime()).toBeLessThanOrEqual(
        afterTime.getTime() + 1000,
      );

      // Check user_roles timestamps
      const userRoleRows = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoleRows).toHaveLength(1);
      expect(userRoleRows[0].createdAt).toBeInstanceOf(Date);
      expect(userRoleRows[0].updatedAt).toBeInstanceOf(Date);
    });

    it('should insert multiple tenants and handle all correctly', async () => {
      const user = createTestUser(tenant1.id, 'David', 'Miller', 'david@example.com', 'dmiller');

      const result = await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity, tenant2.entity, tenant3.entity],
      });

      expect(result.tenants).toHaveLength(3);

      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .orderBy('tenantId', 'asc')
        .execute();

      expect(staffTenantRows).toHaveLength(3);

      const tenantIds = staffTenantRows.map(row => row.tenantId);
      expect(tenantIds).toContain(tenant1.id.attributes.value);
      expect(tenantIds).toContain(tenant2.id.attributes.value);
      expect(tenantIds).toContain(tenant3.id.attributes.value);
    });

    it('should handle upsert on staff_tenants when tenant assignment already exists', async () => {
      const user = createTestUser(tenant1.id, 'Emma', 'Davis', 'emma@example.com', 'edavis');

      // First insert
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      // Insert same user-tenant combination again
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity, tenant2.entity],
      });

      // Should have two staff_tenant records
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenantRows).toHaveLength(2);

      // Verify no duplicate entries
      const tenant1Records = staffTenantRows.filter(
        row => row.tenantId === tenant1.id.attributes.value,
      );
      expect(tenant1Records).toHaveLength(1);
    });

    it('should not insert duplicate user_roles on conflict', async () => {
      const user = createTestUser(tenant1.id, 'Frank', 'Wilson', 'frank@example.com', 'fwilson');

      // First insert
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      // Insert again with same user
      await repo.saveUserWithTenants({
        user,
        tenants: [tenant2.entity],
      });

      // Should still have only one user_role record
      const userRoleRows = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoleRows).toHaveLength(1);
      expect(userRoleRows[0].roleId).toBe(testRole.id.attributes.value);
    });

    it('should handle user with multiple roles', async () => {
      // Create another role
      const role2 = Role.create(
        {
          name: 'Second Test Role',
          description: 'A second test role',
          moduleId: testModuleId,
          isActive: true,
        },
        createdBy,
        updatedBy,
      );

      await db
        .insertInto('identity.roles')
        .values({
          id: role2.id.attributes.value,
          name: role2.attributes.name,
          description: role2.attributes.description,
          moduleId: role2.attributes.moduleId.attributes.value,
          isActive: role2.attributes.isActive,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
        })
        .execute();

      const user = User.create(
        {
          authId: new UUID(),
          tenantId: tenant1.id,
          firstName: 'Grace',
          middleName: null,
          lastName: 'Moore',
          email: 'grace@example.com',
          username: 'gmoore',
          isActive: true,
        },
        [testRole, role2],
        createdBy,
        updatedBy,
      );

      await repo.saveUserWithTenants({
        user,
        tenants: [tenant1.entity],
      });

      const userRoleRows = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoleRows).toHaveLength(2);
      const roleIds = userRoleRows.map(row => row.roleId);
      expect(roleIds).toContain(testRole.id.attributes.value);
      expect(roleIds).toContain(role2.id.attributes.value);
    });

    it('should properly handle transaction rollback on error', async () => {
      const user = createTestUser(tenant1.id, 'Henry', 'Taylor', 'henry@example.com', 'htaylor');

      // Create a tenant entity with invalid ID that doesn't exist in database
      const invalidTenant = new Tenant(
        {
          name: 'Invalid Tenant',
          contactEmail: 'invalid@test.com',
          contactNumber: null,
          address: null,
          isActive: true,
          isPublic: false,
          externalAuthId: new UUID(),
        },
        {
          id: new UUID(), // This ID doesn't exist in the database
          createdBy,
          updatedBy,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      // This should fail due to foreign key constraint
      await expect(
        repo.saveUserWithTenants({
          user,
          tenants: [invalidTenant],
        }),
      ).rejects.toThrow();

      // Verify user was NOT inserted (transaction rolled back)
      const userRows = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .execute();

      expect(userRows).toHaveLength(0);

      // Verify staff_tenant was NOT inserted
      const staffTenantRows = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenantRows).toHaveLength(0);
    });
  });
});
