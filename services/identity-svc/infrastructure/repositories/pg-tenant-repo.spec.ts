import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Tenant, type TenantAttributes } from '@domain/entities/tenant';
import { NotFoundError } from '@intterra/errors';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgTenantRepo } from './pg-tenant-repo';
import { CamelCasePlugin } from 'kysely';
import type { AddTenantRequest } from '@domain/interfaces/tenant-repo';

// Helper to create mock tenant attributes
function createTenantAttributes(overrides: Partial<TenantAttributes> = {}): TenantAttributes {
  return {
    name: 'Test Tenant',
    contactEmail: 'contact@test.com',
    address: '123 Test St',
    contactNumber: '1234567890',
    isActive: true,
    ...overrides,
  };
}

// Helper to create AddTenantRequest with createdBy
function createAddTenantRequest(overrides: Partial<TenantAttributes> = {}): AddTenantRequest {
  const systemUserId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  return {
    ...createTenantAttributes(overrides),
    createdBy: systemUserId,
    updatedBy: systemUserId
  };
}

describe('PgTenantRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let tenantRepo: PgTenantRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;
  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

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
      plugins: [new CamelCasePlugin()]
    });
    tenantRepo = new PgTenantRepo(db);

    // First create the tenant that will be referenced by the user
    await db.insertInto('identity.tenants')
      .values({
        id: systemUserId,
        name: 'System Tenant1',
        contactEmail: 'system1@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId
      })
      .execute();

    // Then create the system user with the tenant reference
    await db.insertInto('identity.users')
      .values({
        id: systemUserId,
        authId: systemUserId,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        isActive: true,
        createdBy: systemUserId,
        tenantId: systemUserId,
        updatedBy: systemUserId
      })
      .execute();

    await db.insertInto('identity.modules')
      .values([
        {
          id: 'fc43964a-c783-4d14-b0d8-511f14880995',
          name: 'Test Module 1',
          description: 'Test description',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId
        },
        {
          id: '2a8e5f3b-6d4c-4e9f-8b7a-1d2c3e4f5a6b',
          name: 'Test Module 2',
          description: 'Test description',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId
        }
      ])
      .onConflict(oc => oc.column('id').doNothing()) // Skip if already exists
      .execute();
  });

  describe('add', () => {
    it('should add a new tenant', async () => {
      const tenantAttrs = createAddTenantRequest();
      const tenant = await tenantRepo.add(tenantAttrs);

      expect(tenant).toBeInstanceOf(Tenant);
      expect(tenant.attributes.name).toBe(tenantAttrs.name);
      expect(tenant.attributes.contactEmail).toBe(tenantAttrs.contactEmail);
      expect(tenant.attributes.address).toBe(tenantAttrs.address);
      expect(tenant.attributes.contactNumber).toBe(tenantAttrs.contactNumber);
      expect(tenant.attributes.isActive).toBe(true);
      expect(tenant.id).toBeInstanceOf(UUID);
      expect(tenant.createdAt).toBeInstanceOf(Date);
      expect(tenant.updatedAt).toBeInstanceOf(Date);
    });

    it('should set default values for optional fields', async () => {
      const minimalTenantAttrs: AddTenantRequest = {
        name: 'Minimal Tenant',
        contactEmail: 'contact@minimal.com',
        address: null,
        contactNumber: null,
        isActive: true,
        createdBy: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
        updatedBy: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479')
      };

      const tenant = await tenantRepo.add(minimalTenantAttrs);

      expect(tenant.attributes.contactEmail).toBe('contact@minimal.com');
      expect(tenant.attributes.address).toBeNull();
      expect(tenant.attributes.contactNumber).toBeNull();
      expect(tenant.attributes.isActive).toBe(true);
    });
  });

  describe('getById', () => {
    it('should get tenant by id', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const foundTenant = await tenantRepo.getById(addedTenant.id);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.attributes.name).toBe(tenantAttrs.name);
      expect(foundTenant?.id.attributes.value).toBe(addedTenant.id.attributes.value);
    });

    it('should return null when getting non-existent tenant', async () => {
      const nonExistentId = new UUID();
      const tenant = await tenantRepo.getById(nonExistentId);
      expect(tenant).toBeNull();
    });
  });

  describe('getByName', () => {
    it('should get tenant by name', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const foundTenant = await tenantRepo.getByName(tenantAttrs.name);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.attributes.name).toBe(tenantAttrs.name);
      expect(foundTenant?.id.attributes.value).toBe(addedTenant.id.attributes.value);
    });

    it('should return null when getting by non-existent name', async () => {
      const tenant = await tenantRepo.getByName('nonexistent-tenant');
      expect(tenant).toBeNull();
    });
  });

  describe('update', () => {
    it('should update a tenant', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);

      const updates = {
        name: 'Updated Tenant',
        contactEmail: 'updated@test.com',
        address: 'Updated Address'
      };

      const updatedTenant = await tenantRepo.update(addedTenant.id, updates);

      expect(updatedTenant.attributes.name).toBe(updates.name);
      expect(updatedTenant.attributes.contactEmail).toBe(updates.contactEmail);
      expect(updatedTenant.attributes.address).toBe(updates.address);
      expect(updatedTenant.id.attributes.value).toBe(addedTenant.id.attributes.value);

      // Verify the update persisted
      const retrievedTenant = await tenantRepo.getById(addedTenant.id);
      expect(retrievedTenant?.attributes.name).toBe(updates.name);
    });

    it('should throw error when updating non-existent tenant', async () => {
      const nonExistentId = new UUID();
      await expect(tenantRepo.update(nonExistentId, { name: 'New Name' }))
        .rejects.toThrow(NotFoundError);
    });
  });

  describe('enableModuleForTenant', () => {
    it('should enable a module for tenant', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID

      await expect(tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: new UUID()
      })).resolves.not.toThrow();

      // Verify module was enabled
      const modules = await tenantRepo.getTenantModules(addedTenant.id);
      const enabledModule = modules.find(m => m.id.attributes.value === moduleId.attributes.value);
      expect(enabledModule).toBeDefined();
      expect(enabledModule?.isActive).toBe(true);
    });
  });

  describe('getTenantModules', () => {
    it('should get all modules for a tenant', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID

      // First enable a module
      await tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: new UUID()
      });

      const modules = await tenantRepo.getTenantModules(addedTenant.id);
      expect(modules).toHaveLength(1);
      expect(modules[0].id.attributes.value).toBe(moduleId.attributes.value);
      expect(modules[0].isActive).toBe(true);
    });

    it('should return empty array for tenant with no modules', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);

      const modules = await tenantRepo.getTenantModules(addedTenant.id);
      expect(modules).toHaveLength(0);
    });
  });

  describe('activateModuleById and deactivateModuleById', () => {
    it('should activate and deactivate a module', async () => {
      const tenantAttrs = createAddTenantRequest();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID

      // First enable the module
      await tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: new UUID()
      });

      // Deactivate the module
      await tenantRepo.setTenantModuleStatus(
        addedTenant.id,
        moduleId,
        false
      );

      // Verify module is deactivated
      let modules = await tenantRepo.getTenantModules(addedTenant.id);
      expect(modules[0].isActive).toBe(false);

      // Activate the module
      await tenantRepo.setTenantModuleStatus(
        addedTenant.id,
        moduleId,
        true
      );

      // Verify module is activated
      modules = await tenantRepo.getTenantModules(addedTenant.id);
      expect(modules[0].isActive).toBe(true);
    });
  });

  describe('searchTenantsWithModules', () => {
    it('should search tenants and their modules', async () => {
      // Use the modules that were already created in beforeEach
      const moduleId1 = new UUID('fc43964a-c783-4d14-b0d8-511f14880995');
      const moduleId2 = new UUID('2a8e5f3b-6d4c-4e9f-8b7a-1d2c3e4f5a6b');

      // Create two tenants
      const tenant1 = await tenantRepo.add(createAddTenantRequest({
        name: 'SearchTest Tenant 1',
        contactEmail: 'search1@test.com'
      }));

      const tenant2 = await tenantRepo.add(createAddTenantRequest({
        name: 'SearchTest Tenant 2',
        contactEmail: 'search2@test.com'
      }));

      // Enable existing modules for tenants
      await tenantRepo.enableModuleForTenant({
        tenantId: tenant1.id,
        moduleId: moduleId1,
        enabledBy: new UUID()
      });

      await tenantRepo.enableModuleForTenant({
        tenantId: tenant2.id,
        moduleId: moduleId2,
        enabledBy: new UUID()
      });

      // Search by tenant name
      const results1 = await tenantRepo.searchTenantsWithModules('SearchTest');
      expect(results1).toHaveLength(2);

      // Search by email
      const results2 = await tenantRepo.searchTenantsWithModules('search1@test.com');
      expect(results2).toHaveLength(1);
      expect(results2[0].name).toBe('SearchTest Tenant 1');
      expect(results2[0].modules).toHaveLength(1);
      expect(results2[0].modules[0].id.attributes.value).toBe(moduleId1.attributes.value);
    });

    it('should return empty array when no tenants match search', async () => {
      const results = await tenantRepo.searchTenantsWithModules('nonexistent');
      expect(results).toHaveLength(0);
    });
  });
});