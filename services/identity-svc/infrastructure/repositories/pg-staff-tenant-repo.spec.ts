import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { CamelCasePlugin } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgStaffTenantRepo } from './pg-staff-tenant-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities/user';
import { Tenant } from '@domain/entities/tenant';
import { Role } from '@domain/entities';
import type { CreateStaffTenantData } from '@domain/interfaces/staff-tenant-repo';

const systemUserId = new UUID();

describe('PgStaffTenantRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let repo: PgStaffTenantRepo;
  let pool: Pool;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let defaultTenantId: UUID;
  let tenant1Id: UUID;
  let tenant2Id: UUID;
  let tenant3Id: UUID;
  let moduleId: UUID;

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool: pool }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgStaffTenantRepo(db);
  }, 60000);

  afterAll(async () => {
    await db.destroy();
    await pgContainer.stop();
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  beforeEach(async () => {
    await pool.query('BEGIN');

    // Setup test data
    await setupTestData();
  });

  async function setupTestData(): Promise<void> {
    defaultTenantId = new UUID();
    tenant1Id = new UUID();
    tenant2Id = new UUID();
    tenant3Id = new UUID();
    moduleId = new UUID();

    // Create module with unique name per test
    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: `Test Module ${moduleId.attributes.value}`,
        description: 'Test Module Description',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Create default tenant with unique name
    await db
      .insertInto('identity.tenants')
      .values({
        id: defaultTenantId.attributes.value,
        name: `Default Tenant ${defaultTenantId.attributes.value}`,
        contactEmail: 'default@example.com',
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Create additional tenants with unique names
    await db
      .insertInto('identity.tenants')
      .values([
        {
          id: tenant1Id.attributes.value,
          name: `Tenant 1 ${tenant1Id.attributes.value}`,
          contactEmail: 'tenant1@example.com',
          contactNumber: null,
          address: null,
          externalAuthId: new UUID().attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: tenant2Id.attributes.value,
          name: `Tenant 2 ${tenant2Id.attributes.value}`,
          contactEmail: 'tenant2@example.com',
          contactNumber: null,
          address: null,
          externalAuthId: new UUID().attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: tenant3Id.attributes.value,
          name: `Tenant 3 ${tenant3Id.attributes.value}`,
          contactEmail: 'tenant3@example.com',
          contactNumber: null,
          address: null,
          externalAuthId: new UUID().attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
      ])
      .execute();

    // Create tenant-module relationships
    await db
      .insertInto('identity.tenant_modules')
      .values([
        {
          tenantId: defaultTenantId.attributes.value,
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          tenantId: tenant1Id.attributes.value,
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          tenantId: tenant2Id.attributes.value,
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          tenantId: tenant3Id.attributes.value,
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
      ])
      .execute();
  }

  function createMockUser(tenantId: UUID, overrides: any = {}): User {
    const authId = new UUID();
    return User.create(
      {
        authId,
        tenantId,
        firstName: 'John',
        middleName: null,
        lastName: 'Doe',
        email: 'john.doe@example.com',
        username: 'johndoe',
        phoneNumber: '+1234567890',
        isActive: true,
        ...overrides,
      },
      [],
      systemUserId,
      systemUserId,
    );
  }

  function createMockTenant(tenantId: UUID, name: string): Tenant {
    // Create tenant with specified ID via constructor
    return new Tenant(
      {
        name,
        contactEmail: `${name.toLowerCase().replace(' ', '')}@example.com`,
        contactNumber: null,
        address: null,
        isActive: true,
        isPublic: false,
        externalAuthId: new UUID().attributes.value,
      },
      {
        id: tenantId,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      },
    );
  }

  function createMockRole(name: string): Role {
    return Role.create(
      {
        name,
        moduleId,
        isActive: true,
      },
      systemUserId,
      systemUserId,
    );
  }

  describe('save', () => {
    it('should save a new staff tenant assignment', async () => {
      const userId = new UUID();
      const user = createMockUser(defaultTenantId, { email: 'staff@example.com', username: 'staffuser' });

      // Create user in database
      await db
        .insertInto('identity.users')
        .values({
          id: userId.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: defaultTenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          phoneNumber: user.attributes.phoneNumber,
          isActive: user.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const input: CreateStaffTenantData = {
        userId,
        tenantId: tenant1Id,
        isActive: true,
      };

      const result = await repo.save(input, systemUserId);

      expect(result).toBeDefined();
      expect(result.id).toBeInstanceOf(UUID);
      expect(result.attributes.userId.attributes.value).toBe(userId.attributes.value);
      expect(result.attributes.tenantId.attributes.value).toBe(tenant1Id.attributes.value);
      expect(result.attributes.isActive).toBe(true);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.createdBy).toBeInstanceOf(UUID);
      expect(result.updatedBy).toBeInstanceOf(UUID);

      // Verify in database
      const dbRecord = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .executeTakeFirst();

      expect(dbRecord).toBeDefined();
      expect(dbRecord?.isActive).toBe(true);
    });

    it('should update existing staff tenant assignment on conflict', async () => {
      const userId = new UUID();
      const user = createMockUser(defaultTenantId, { email: 'staff2@example.com', username: 'staffuser2' });

      // Create user in database
      await db
        .insertInto('identity.users')
        .values({
          id: userId.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: defaultTenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          phoneNumber: user.attributes.phoneNumber,
          isActive: user.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // First save - inactive
      const input1: CreateStaffTenantData = {
        userId,
        tenantId: tenant1Id,
        isActive: false,
      };
      const result1 = await repo.save(input1, systemUserId);
      expect(result1.attributes.isActive).toBe(false);

      // Second save - active (should update)
      const input2: CreateStaffTenantData = {
        userId,
        tenantId: tenant1Id,
        isActive: true,
      };
      const result2 = await repo.save(input2, systemUserId);
      expect(result2.attributes.isActive).toBe(true);

      // Verify only one record exists
      const records = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .execute();

      expect(records).toHaveLength(1);
      expect(records[0].isActive).toBe(true);
    });
  });

  describe('saveUserWithTenants', () => {
    it('should save user and tenant assignments in a transaction', async () => {
      const user = createMockUser(defaultTenantId, { email: 'newstaff@example.com', username: 'newstaff' });
      // Use existing tenants from setupTestData - don't create new ones
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1'), createMockTenant(tenant2Id, 'Tenant 2')];

      const result = await repo.saveUserWithTenants({ user, tenants });

      expect(result.user).toBeDefined();
      expect(result.tenants).toHaveLength(2);

      // Verify user was created
      const dbUser = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .executeTakeFirst();

      expect(dbUser).toBeDefined();
      expect(dbUser?.email).toBe(user.attributes.email);

      // Verify tenant assignments
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(2);
      expect(staffTenants.map(st => st.tenantId)).toContain(tenant1Id.attributes.value);
      expect(staffTenants.map(st => st.tenantId)).toContain(tenant2Id.attributes.value);
    });

    it('should save user with roles and tenant assignments', async () => {
      const role1 = createMockRole('Admin Role');
      const role2 = createMockRole('User Role');

      // Create roles in database
      await db
        .insertInto('identity.roles')
        .values([
          {
            id: role1.id.attributes.value,
            name: role1.attributes.name,
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: role2.id.attributes.value,
            name: role2.attributes.name,
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const user = User.create(
        {
          authId: new UUID(),
          tenantId: defaultTenantId,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          username: 'janesmith',
          phoneNumber: '+1234567890',
          isActive: true,
        },
        [role1, role2],
        systemUserId,
        systemUserId,
      );

      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      const result = await repo.saveUserWithTenants({ user, tenants });

      expect(result.user).toBeDefined();
      expect(result.tenants).toHaveLength(1);

      // Verify user roles
      const userRoles = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoles).toHaveLength(2);
      expect(userRoles.map(ur => ur.roleId)).toContain(role1.id.attributes.value);
      expect(userRoles.map(ur => ur.roleId)).toContain(role2.id.attributes.value);
    });

    it('should handle user with no roles', async () => {
      const user = createMockUser(defaultTenantId, { email: 'noroles@example.com', username: 'noroles' });
      // Use existing tenant from setupTestData
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      const result = await repo.saveUserWithTenants({ user, tenants });

      expect(result.user).toBeDefined();

      // Verify no roles were created
      const userRoles = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoles).toHaveLength(0);
    });

    it('should handle user with no tenant assignments', async () => {
      const user = createMockUser(defaultTenantId, { email: 'notenants@example.com', username: 'notenants' });
      const tenants: any[] = [];

      const result = await repo.saveUserWithTenants({ user, tenants });

      expect(result.user).toBeDefined();
      expect(result.tenants).toHaveLength(0);

      // Verify user was created
      const dbUser = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .executeTakeFirst();

      expect(dbUser).toBeDefined();

      // Verify no tenant assignments
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(0);
    });

    it('should update existing user on conflict', async () => {
      const user = createMockUser(defaultTenantId, { email: 'updateuser@example.com', username: 'updateuser' });
      // Use existing tenant from setupTestData
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      // First save
      await repo.saveUserWithTenants({ user, tenants });

      // Update user
      user.attributes.firstName = 'Updated';
      user.attributes.lastName = 'Name';

      // Second save (should update)
      const result = await repo.saveUserWithTenants({ user, tenants });

      expect(result.user).toBeDefined();

      // Verify user was updated
      const dbUser = await db
        .selectFrom('identity.users')
        .selectAll()
        .where('id', '=', user.id.attributes.value)
        .executeTakeFirst();

      expect(dbUser?.firstName).toBe('Updated');
      expect(dbUser?.lastName).toBe('Name');
    });

    it('should update staff tenant status on conflict', async () => {
      const user = createMockUser(defaultTenantId, { email: 'updatetenants@example.com', username: 'updatetenants' });
      // Use existing tenant from setupTestData
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      // First save
      await repo.saveUserWithTenants({ user, tenants });

      // Deactivate the staff tenant manually
      await db
        .updateTable('identity.staff_tenants')
        .set({ isActive: false })
        .where('userId', '=', user.id.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .execute();

      // Verify it was deactivated
      let staffTenant = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .executeTakeFirst();

      expect(staffTenant?.isActive).toBe(false);

      // Second save (should reactivate)
      await repo.saveUserWithTenants({ user, tenants });

      // Verify it was reactivated
      staffTenant = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .executeTakeFirst();

      expect(staffTenant?.isActive).toBe(true);
    });

    it('should not duplicate user roles on conflict', async () => {
      const role = createMockRole('Test Role');

      // Create role in database
      await db
        .insertInto('identity.roles')
        .values({
          id: role.id.attributes.value,
          name: role.attributes.name,
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const user = User.create(
        {
          authId: new UUID(),
          tenantId: defaultTenantId,
          firstName: 'Test',
          middleName: null,
          lastName: 'User',
          email: 'testduproles@example.com',
          username: 'testduproles',
          phoneNumber: '+1234567890',
          isActive: true,
        },
        [role],
        systemUserId,
        systemUserId,
      );

      // Use existing tenant from setupTestData
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      // First save
      await repo.saveUserWithTenants({ user, tenants });

      // Second save (should not duplicate roles)
      await repo.saveUserWithTenants({ user, tenants });

      // Verify no duplicate roles
      const userRoles = await db
        .selectFrom('identity.user_roles')
        .selectAll()
        .where('userId', '=', user.id.attributes.value)
        .execute();

      expect(userRoles).toHaveLength(1);
    });

    it('should throw error on transaction failure', async () => {
      const user = createMockUser(new UUID(), { email: 'failure@example.com', username: 'failure' });
      const tenants = [createMockTenant(tenant1Id, 'Tenant 1')];

      // Invalid tenant ID will cause foreign key constraint violation
      await expect(repo.saveUserWithTenants({ user, tenants })).rejects.toThrow('Failed to save staff tenant');
    });
  });

  describe('getAllTenantsAndUpdateStaffTenantTable', () => {
    let userId: UUID;

    beforeEach(async () => {
      userId = new UUID();
      const user = createMockUser(defaultTenantId, { email: 'staffmgmt@example.com', username: 'staffmgmt' });

      // Create user in database
      await db
        .insertInto('identity.users')
        .values({
          id: userId.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: defaultTenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          phoneNumber: user.attributes.phoneNumber,
          isActive: user.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
    });

    it('should keep specified tenant assignments', async () => {
      // Create initial staff tenant assignments
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: tenant1Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant2Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant3Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1Id, tenant2Id],
        defaultTenantId.attributes.value,
        false,
      );

      expect(result).toEqual([tenant1Id.attributes.value, tenant2Id.attributes.value]);

      // Verify tenant3 was removed
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(2);
      expect(staffTenants.map(st => st.tenantId)).toContain(tenant1Id.attributes.value);
      expect(staffTenants.map(st => st.tenantId)).toContain(tenant2Id.attributes.value);
      expect(staffTenants.map(st => st.tenantId)).not.toContain(tenant3Id.attributes.value);
    });

    it('should remove all non-default tenants when keeping empty list', async () => {
      // Create initial staff tenant assignments
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: tenant1Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant2Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId.attributes.value,
        false,
      );

      expect(result).toEqual([]);

      // Verify all non-default tenants were removed
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(0);
    });

    it('should never remove default tenant assignment', async () => {
      // Create staff tenant assignments including default
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: defaultTenantId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant1Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId.attributes.value,
        false,
      );

      expect(result).toEqual([]);

      // Verify default tenant was NOT removed
      const defaultTenant = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', defaultTenantId.attributes.value)
        .executeTakeFirst();

      expect(defaultTenant).toBeDefined();

      // Verify non-default tenant was removed
      const tenant1 = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .where('tenantId', '=', tenant1Id.attributes.value)
        .executeTakeFirst();

      expect(tenant1).toBeUndefined();
    });

    it('should assign all tenants except default when assignAll is true', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [],
        defaultTenantId.attributes.value,
        true,
      );

      // Should return all tenant IDs except default (note: may include default policy tenant from migrations)
      expect(result.length).toBeGreaterThanOrEqual(3);
      expect(result).toContain(tenant1Id.attributes.value);
      expect(result).toContain(tenant2Id.attributes.value);
      expect(result).toContain(tenant3Id.attributes.value);
      expect(result).not.toContain(defaultTenantId.attributes.value);
    });

    it('should use tenantsToKeep over assignAll when both provided', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1Id],
        defaultTenantId.attributes.value,
        true, // assignAll is true but tenantIdsToKeep is not empty
      );

      // Should use tenantIdsToKeep, not all tenants
      expect(result).toEqual([tenant1Id.attributes.value]);
    });

    it('should handle user with no existing staff tenant assignments', async () => {
      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1Id],
        defaultTenantId.attributes.value,
        false,
      );

      expect(result).toEqual([tenant1Id.attributes.value]);

      // Verify no records exist (since we're only keeping, not creating)
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(0);
    });

    it('should preserve staff tenants that are in keep list', async () => {
      // Create initial assignments
      await db
        .insertInto('identity.staff_tenants')
        .values([
          {
            userId: userId.attributes.value,
            tenantId: tenant1Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            userId: userId.attributes.value,
            tenantId: tenant2Id.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await repo.getAllTenantsAndUpdateStaffTenantTable(
        userId,
        [tenant1Id, tenant2Id],
        defaultTenantId.attributes.value,
        false,
      );

      expect(result).toEqual([tenant1Id.attributes.value, tenant2Id.attributes.value]);

      // Verify both tenants still exist
      const staffTenants = await db
        .selectFrom('identity.staff_tenants')
        .selectAll()
        .where('userId', '=', userId.attributes.value)
        .execute();

      expect(staffTenants).toHaveLength(2);
    });
  });
});
