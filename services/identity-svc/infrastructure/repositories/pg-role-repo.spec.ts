import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgRoleRepo } from './pg-role-repo';
import { CamelCasePlugin } from 'kysely';

const systemUserId = new UUID();
const moduleId = new UUID();
const tenantId = new UUID();

describe('PgRoleRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let roleRepo: PgRoleRepo;
  // let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  // let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;
  // beforeAll(async () => {
  //   const result = await setupDatabaseSnapshot();
  //   ({ pgContainer } = result);
  //   snapshot = result;
  // });

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    roleRepo = new PgRoleRepo(db);

    // Set up required test data - tenant, module, and tenant_modules
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Test Module',
        description: 'A test module',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    await db
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: tenantId.attributes.value,
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();
  });

  describe('getById', () => {
    it('should get role by id', async () => {
      // First insert a role directly into the database
      const roleId = new UUID();
      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'Test Role',
          description: 'Test role description',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const foundRole = await roleRepo.getById(roleId);

      expect(foundRole).not.toBeNull();
      expect(foundRole?.attributes.name).toBe('Test Role');
      expect(foundRole?.attributes.description).toBe('Test role description');
      expect(foundRole?.attributes.moduleId.attributes.value).toBe(moduleId.attributes.value);
      expect(foundRole?.attributes.isActive).toBe(true);
      expect(foundRole?.id.attributes.value).toBe(roleId.attributes.value);
    });

    it('should return null when getting non-existent role', async () => {
      const nonExistentId = new UUID();
      const role = await roleRepo.getById(nonExistentId);
      expect(role).toBeNull();
    });
  });

  describe('getByName', () => {
    it('should get role by name', async () => {
      const roleId = new UUID();
      const roleName = 'Unique Role Name';

      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: roleName,
          description: 'Role found by name',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const foundRole = await roleRepo.getByName(roleName);

      expect(foundRole).not.toBeNull();
      expect(foundRole?.attributes.name).toBe(roleName);
      expect(foundRole?.attributes.description).toBe('Role found by name');
      expect(foundRole?.id.attributes.value).toBe(roleId.attributes.value);
    });

    it('should return null when getting by non-existent name', async () => {
      const role = await roleRepo.getByName('Non Existent Role');
      expect(role).toBeNull();
    });

    it('should be case sensitive when searching by name', async () => {
      const roleId = new UUID();
      const roleName = 'CaseSensitiveRole';

      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: roleName,
          description: 'Case sensitive role',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const foundRole = await roleRepo.getByName('casesensitiverole');
      expect(foundRole).toBeNull();

      const correctCaseRole = await roleRepo.getByName(roleName);
      expect(correctCaseRole).not.toBeNull();
    });
  });

  describe('getRolesByNames', () => {
    beforeEach(async () => {
      // Insert test roles
      const roleData = [
        { id: new UUID(), name: 'Editor', description: 'Can edit content' },
        { id: new UUID(), name: 'Viewer', description: 'Can view content' },
        { id: new UUID(), name: 'Admin', description: 'Full access' },
        { id: new UUID(), name: 'Inactive Role', description: 'Inactive role', isActive: false },
      ];

      for (const role of roleData) {
        await db
          .insertInto('identity.roles')
          .values({
            id: role.id.attributes.value,
            name: role.name,
            description: role.description,
            moduleId: moduleId.attributes.value,
            isActive: role.isActive ?? true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }
    });

    it('should get roles by names for active tenant and module', async () => {
      const roleNames = ['Editor', 'Viewer'];
      const roles = await roleRepo.getRolesByNames(roleNames, tenantId);

      expect(roles).toHaveLength(2);
      expect(roles.map(r => r.attributes.name)).toEqual(expect.arrayContaining(roleNames));

      // Verify all returned roles are active
      roles.forEach(role => {
        expect(role.attributes.isActive).toBe(true);
      });
    });

    it('should return empty array when no roles match the names', async () => {
      const roleNames = ['NonExistent1', 'NonExistent2'];
      const roles = await roleRepo.getRolesByNames(roleNames, tenantId);

      expect(roles).toHaveLength(0);
    });

    it('should not return inactive roles', async () => {
      const roleNames = ['Editor', 'Inactive Role'];
      const roles = await roleRepo.getRolesByNames(roleNames, tenantId);

      expect(roles).toHaveLength(1);
      expect(roles[0].attributes.name).toBe('Editor');
    });

    it('should not return roles when tenant_module is inactive', async () => {
      // Deactivate the tenant_module relationship
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const roleNames = ['Editor', 'Viewer'];
      const roles = await roleRepo.getRolesByNames(roleNames, tenantId);

      expect(roles).toHaveLength(0);
    });

    it('should return partial matches when some names exist', async () => {
      const roleNames = ['Editor', 'NonExistent', 'Admin'];
      const roles = await roleRepo.getRolesByNames(roleNames, tenantId);

      expect(roles).toHaveLength(2);
      expect(roles.map(r => r.attributes.name)).toEqual(
        expect.arrayContaining(['Editor', 'Admin']),
      );
    });

    it('should not return roles for different tenant', async () => {
      const differentTenantId = new UUID();

      // Create a different tenant (without setting up tenant_modules for it)
      await db
        .insertInto('identity.tenants')
        .values({
          id: differentTenantId.attributes.value,
          name: 'Different Tenant',
          contactEmail: 'different@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const roleNames = ['Editor', 'Viewer'];
      const roles = await roleRepo.getRolesByNames(roleNames, differentTenantId);

      expect(roles).toHaveLength(0);
    });
  });

  describe('getRolesByTenant', () => {
    beforeEach(async () => {
      // Insert test roles (3 active, 1 inactive) for the linked module
      const roleData = [
        { id: new UUID(), name: 'TenantEditor', description: 'Editor role' },
        { id: new UUID(), name: 'TenantViewer', description: 'Viewer role' },
        { id: new UUID(), name: 'TenantAdmin', description: 'Admin role' },
        { id: new UUID(), name: 'TenantInactive', description: 'Inactive role', isActive: false },
      ];

      for (const role of roleData) {
        await db
          .insertInto('identity.roles')
          .values({
            id: role.id.attributes.value,
            name: role.name,
            description: role.description,
            moduleId: moduleId.attributes.value,
            isActive: role.isActive ?? true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }
    });

    it('should return all active roles for tenant', async () => {
      const roles = await roleRepo.getRolesByTenant(tenantId);
      const roleNames = roles.map(r => r.attributes.name);

      expect(roles).toHaveLength(3); // excludes inactive
      expect(roleNames).toEqual(
        expect.arrayContaining(['TenantEditor', 'TenantViewer', 'TenantAdmin']),
      );
      expect(roleNames).not.toContain('TenantInactive');
      roles.forEach(r => expect(r.attributes.isActive).toBe(true));
    });

    it('should not return inactive roles', async () => {
      const roles = await roleRepo.getRolesByTenant(tenantId);
      expect(roles.find(r => r.attributes.name === 'TenantInactive')).toBeUndefined();
    });

    it('should return empty array when tenant_module is inactive', async () => {
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const roles = await roleRepo.getRolesByTenant(tenantId);
      expect(roles).toHaveLength(0);
    });

    it('should not include roles from modules not linked to tenant', async () => {
      // Create another module and role under it (no tenant_modules link)
      const otherModuleId = new UUID();
      await db
        .insertInto('identity.modules')
        .values({
          id: otherModuleId.attributes.value,
          name: 'Unlinked Module',
          description: 'Should not be included',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.roles')
        .values({
          id: new UUID().attributes.value,
          name: 'UnlinkedRole',
          description: 'Role for unlinked module',
          moduleId: otherModuleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const roles = await roleRepo.getRolesByTenant(tenantId);
      const roleNames = roles.map(r => r.attributes.name);
      expect(roleNames).not.toContain('UnlinkedRole');
    });

    it('should return empty array when tenant has no roles', async () => {
      // Create a fresh tenant with module link but no roles
      const newTenantId = new UUID();
      const newModuleId = new UUID();
      await db
        .insertInto('identity.tenants')
        .values({
          id: newTenantId.attributes.value,
          name: 'Empty Tenant',
          contactEmail: 'empty@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.modules')
        .values({
          id: newModuleId.attributes.value,
          name: 'Empty Module',
          description: 'Module without roles',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.tenant_modules')
        .values({
          tenantId: newTenantId.attributes.value,
          moduleId: newModuleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const roles = await roleRepo.getRolesByTenant(newTenantId);
      expect(roles).toHaveLength(0);
    });
  });
  describe('getRoleById', () => {
    it('should get role by id when tenant and module are active', async () => {
      // Insert a role
      const roleId = new UUID();
      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'Scoped Role',
          description: 'Role scoped by tenant',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const foundRole = await roleRepo.getRoleById(tenantId, roleId);

      expect(foundRole).not.toBeNull();
      expect(foundRole?.role.attributes.name).toBe('Scoped Role');
      expect(foundRole?.role.attributes.description).toBe('Role scoped by tenant');
      expect(foundRole?.role.attributes.moduleId.attributes.value).toBe(moduleId.attributes.value);
      expect(foundRole?.role.attributes.isActive).toBe(true);
      expect(foundRole?.role.id.attributes.value).toBe(roleId.attributes.value);
    });

    it('should return null when role does not exist', async () => {
      const nonExistentId = new UUID();
      const role = await roleRepo.getRoleById(tenantId, nonExistentId);
      expect(role).toBeNull();
    });

    it('should return null when tenant_module is inactive', async () => {
      const roleId = new UUID();
      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'InactiveTenantModuleRole',
          description: 'Role with inactive tenant_module',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // deactivate tenant_module
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const foundRole = await roleRepo.getRoleById(tenantId, roleId);
      expect(foundRole).toBeNull();
    });

    it('should return null when role is inactive', async () => {
      const roleId = new UUID();
      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'InactiveRole',
          description: 'Inactive role',
          moduleId: moduleId.attributes.value,
          isActive: false,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const foundRole = await roleRepo.getRoleById(tenantId, roleId);
      expect(foundRole).toBeNull();
    });

    it('should not return role if linked to different tenant', async () => {
      const otherTenantId = new UUID();
      const otherModuleId = new UUID();
      const roleId = new UUID();

      // create another tenant & module with tenant_module link
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'OtherTenant',
          contactEmail: 'other@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.modules')
        .values({
          id: otherModuleId.attributes.value,
          name: 'OtherModule',
          description: 'Another module',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.tenant_modules')
        .values({
          tenantId: otherTenantId.attributes.value,
          moduleId: otherModuleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'OtherTenantRole',
          description: 'Role for different tenant',
          moduleId: otherModuleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Try to fetch with original tenantId
      const foundRole = await roleRepo.getRoleById(tenantId, roleId);
      expect(foundRole).toBeNull();
    });
  });

  await Promise.resolve();
});
