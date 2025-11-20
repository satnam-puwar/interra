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
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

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
      expect(roles.map(r => r.attributes.name)).toEqual(expect.arrayContaining(['Editor', 'Admin']));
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
      expect(roleNames).toEqual(expect.arrayContaining(['TenantEditor', 'TenantViewer', 'TenantAdmin']));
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

  describe('getRolesByIds', () => {
    it('returns multiple roles by their IDs when they are accessible to the tenant', async () => {
      const roleId1 = new UUID();
      const roleId2 = new UUID();

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: roleId1.attributes.value,
            name: 'Role One',
            description: 'First role',
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: roleId2.attributes.value,
            name: 'Role Two',
            description: 'Second role',
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const roles = await roleRepo.getRolesByIds(tenantId, [roleId1, roleId2]);

      expect(roles).toHaveLength(2);
      const names = roles.map((r: { attributes: { name: string } }) => r.attributes.name);
      expect(names).toEqual(expect.arrayContaining(['Role One', 'Role Two']));
    });

    it('returns empty array when no role IDs are provided', async () => {
      const roles = await roleRepo.getRolesByIds(tenantId, []);
      expect(roles).toEqual([]);
    });

    it('filters out inactive roles', async () => {
      const activeRoleId = new UUID();
      const inactiveRoleId = new UUID();

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: activeRoleId.attributes.value,
            name: 'Active Role',
            description: 'Active role',
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: inactiveRoleId.attributes.value,
            name: 'Inactive Role',
            description: 'Inactive role',
            moduleId: moduleId.attributes.value,
            isActive: false,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const roles = await roleRepo.getRolesByIds(tenantId, [activeRoleId, inactiveRoleId]);

      expect(roles).toHaveLength(1);
      expect(roles[0].attributes.name).toBe('Active Role');
    });

    it('returns only roles belonging to modules enabled for the tenant', async () => {
      const otherTenantId = new UUID();
      const otherModuleId = new UUID();

      // Set up another tenant with different module
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Other Tenant',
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
          name: 'Other Module',
          description: 'Module for other tenant',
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

      const accessibleRoleId = new UUID();
      const inaccessibleRoleId = new UUID();

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: accessibleRoleId.attributes.value,
            name: 'Accessible Role',
            description: 'Role in tenant module',
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: inaccessibleRoleId.attributes.value,
            name: 'Inaccessible Role',
            description: 'Role in other tenant module',
            moduleId: otherModuleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const roles = await roleRepo.getRolesByIds(tenantId, [accessibleRoleId, inaccessibleRoleId]);

      expect(roles).toHaveLength(1);
      expect(roles[0].attributes.name).toBe('Accessible Role');
    });

    it('returns empty array when tenant module is inactive', async () => {
      const roleId = new UUID();

      await db
        .insertInto('identity.roles')
        .values({
          id: roleId.attributes.value,
          name: 'Test Role',
          description: 'Test role',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Deactivate the tenant module
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const roles = await roleRepo.getRolesByIds(tenantId, [roleId]);

      expect(roles).toEqual([]);
    });

    it('returns empty array when none of the provided role IDs exist', async () => {
      const nonExistentId1 = new UUID();
      const nonExistentId2 = new UUID();

      const roles = await roleRepo.getRolesByIds(tenantId, [nonExistentId1, nonExistentId2]);

      expect(roles).toEqual([]);
    });

    it('returns only found roles when some IDs do not exist', async () => {
      const existingRoleId = new UUID();
      const nonExistentId = new UUID();

      await db
        .insertInto('identity.roles')
        .values({
          id: existingRoleId.attributes.value,
          name: 'Existing Role',
          description: 'This role exists',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const roles = await roleRepo.getRolesByIds(tenantId, [existingRoleId, nonExistentId]);

      expect(roles).toHaveLength(1);
      expect(roles[0].attributes.name).toBe('Existing Role');
    });
  });

  describe('getRolesByModules', () => {
    it('returns only active roles for modules linked to the tenant', async () => {
      // Create another module linked to the same tenant
      const moduleBId = new UUID();
      await db
        .insertInto('identity.modules')
        .values({
          id: moduleBId.attributes.value,
          name: 'Module B',
          description: 'Second module',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await db
        .insertInto('identity.tenant_modules')
        .values({
          tenantId: tenantId.attributes.value,
          moduleId: moduleBId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Unlinked module (no tenant_modules row)
      const moduleCId = new UUID();
      await db
        .insertInto('identity.modules')
        .values({
          id: moduleCId.attributes.value,
          name: 'Module C',
          description: 'Unlinked module',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Seed roles across modules
      const rolesToInsert = [
        { name: 'A1', module: moduleId, isActive: true },
        { name: 'A2_inactive', module: moduleId, isActive: false },
        { name: 'B1', module: moduleBId, isActive: true },
        { name: 'C1', module: moduleCId, isActive: true }, // should not appear (unlinked module)
      ];
      for (const r of rolesToInsert) {
        await db
          .insertInto('identity.roles')
          .values({
            id: new UUID().attributes.value,
            name: r.name,
            description: `${r.name} description`,
            moduleId: r.module.attributes.value,
            isActive: r.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }

      const result = await roleRepo.getRolesByModules([moduleId, moduleBId], tenantId);
      const names = result.map(r => r.attributes.name);
      expect(names).toEqual(expect.arrayContaining(['A1', 'B1']));
      expect(names).not.toContain('A2_inactive');
      expect(names).not.toContain('C1');
      // Only two active, linked roles
      expect(result).toHaveLength(2);
    });

    it('returns empty when tenant_module is inactive', async () => {
      // Insert an active role under the default linked module
      await db
        .insertInto('identity.roles')
        .values({
          id: new UUID().attributes.value,
          name: 'DeactivatedLinkRole',
          description: 'Should not be returned when link inactive',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Deactivate tenant_modules link for this module
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const result = await roleRepo.getRolesByModules([moduleId], tenantId);
      expect(result).toHaveLength(0);
    });

    it('returns empty array when moduleIds is empty', async () => {
      const result = await roleRepo.getRolesByModules([], tenantId);
      expect(result).toEqual([]);
    });

    it('ignores module IDs without roles or linkage and returns available ones', async () => {
      const hasRoleModuleId = moduleId; // already linked in beforeEach
      const missingModuleId = new UUID(); // not created, no link

      // Seed single role under linked module
      await db
        .insertInto('identity.roles')
        .values({
          id: new UUID().attributes.value,
          name: 'OnlyHere',
          description: 'Present only in linked module',
          moduleId: hasRoleModuleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await roleRepo.getRolesByModules([hasRoleModuleId, missingModuleId], tenantId);
      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('OnlyHere');
    });
  });

  describe('getRolesPaginated', () => {
    beforeEach(async () => {
      // Insert test roles with different attributes to test sorting and filtering
      const roleData = [
        { id: new UUID(), name: 'Admin Role', description: 'Admin access', isActive: true },
        { id: new UUID(), name: 'User Role', description: 'Basic access', isActive: true },
        { id: new UUID(), name: 'Manager Role', description: 'Management access', isActive: true },
        { id: new UUID(), name: 'Viewer Role', description: 'View only access', isActive: true },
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
            isActive: role.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }
    });

    it('should return paginated roles with default pagination (page 1, limit 20)', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
      });

      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
      expect(result.roles.length).toBe(4); // Only active roles
      expect(result.pagination.total).toBe(4);
    });

    it('should return correct page and limit when specified', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        page: 1,
        limit: 2,
      });

      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(2);
      expect(result.roles.length).toBe(2);
      expect(result.pagination.total).toBe(4); // Total count should still be 4 (all active roles)
    });

    it('should handle search parameter correctly', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        search: 'admin',
      });

      expect(result.roles.length).toBe(1);
      expect(result.roles[0].attributes.name).toBe('Admin Role');
    });

    it('should sort by name in ascending order by default', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
      });

      const names = result.roles.map(role => role.attributes.name);
      expect(names).toEqual(['Admin Role', 'Manager Role', 'User Role', 'Viewer Role']);
    });

    it('should sort by name in descending order when specified', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        sortBy: 'name',
        sortDir: 'desc',
      });

      const names = result.roles.map(role => role.attributes.name);
      expect(names).toEqual(['Viewer Role', 'User Role', 'Manager Role', 'Admin Role']);
    });

    it('should filter by isActive when specified', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        isActive: false,
      });

      expect(result.roles.length).toBe(1);
      expect(result.roles[0].attributes.name).toBe('Inactive Role');
    });

    it('should return empty result for non-existent tenant', async () => {
      const nonExistentTenantId = new UUID();
      const result = await roleRepo.getRolesPaginated({
        tenantId: nonExistentTenantId,
      });

      expect(result.roles.length).toBe(0);
      expect(result.pagination.total).toBe(0);
    });

    it('should return empty result when tenant_module is inactive', async () => {
      // Deactivate tenant_module relationship
      await db
        .updateTable('identity.tenant_modules')
        .set({ isActive: false })
        .where('tenantId', '=', tenantId.attributes.value)
        .where('moduleId', '=', moduleId.attributes.value)
        .execute();

      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
      });

      expect(result.roles.length).toBe(0);
      expect(result.pagination.total).toBe(0);
    });

    it('should handle invalid page and limit values gracefully', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        page: -1,
        limit: -5,
      });

      // Invalid values should default to: page=1, limit=20
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
      expect(result.roles.length).toBeGreaterThan(0);
    });

    it('should clamp limit to maximum of 100', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        page: 1,
        limit: 500, // Exceeds maximum
      });

      expect(result.pagination.limit).toBe(100);
      expect(result.pagination.page).toBe(1);
    });

    it('should handle zero values by using defaults', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        page: 0,
        limit: 0,
      });

      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
    });

    it('should handle non-integer values by using defaults', async () => {
      const result = await roleRepo.getRolesPaginated({
        tenantId: tenantId,
        page: 1.5,
        limit: 10.7,
      });

      // Non-integers should fallback to defaults
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
    });
  });

  await Promise.resolve();
});
