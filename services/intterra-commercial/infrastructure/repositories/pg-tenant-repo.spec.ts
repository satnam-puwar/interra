import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IntterraCommercialDB } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Tenant } from '@domain/entities/tenant';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgTenantRepo } from './pg-tenant-repo';
import { CommonError } from '@intterra/errors';

// Helper to create mock tenant attributes
function createTenantAttributes(overrides: Partial<Tenant['attributes']> = {}) : Tenant['attributes'] {
  return {
    tenantName: 'Test Tenant',
    contactEmail: 'contact@test.com',
    address: '123 Test St',
    phoneNumber: '1234567890',
    defaultRegion: 'us-east-1',
    storageLocation: 's3://test-bucket',
    isActive: true,
    createdBy: 'system',
    ...overrides,
  };
}

describe('PgTenantRepo', async () => {
  let db: Kysely<IntterraCommercialDB>;
  let tenantRepo: PgTenantRepo;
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
    db = new Kysely<IntterraCommercialDB>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
    });
    tenantRepo = new PgTenantRepo(db);
  });

  describe('add', () => {
    it('should add a new tenant', async () => {
      const tenantAttrs = createTenantAttributes();
      const tenant = await tenantRepo.add(tenantAttrs);

      expect(tenant).toBeInstanceOf(Tenant);
      expect(tenant.tenantName).toBe(tenantAttrs.tenantName);
      expect(tenant.contactEmail).toBe(tenantAttrs.contactEmail);
      expect(tenant.address).toBe(tenantAttrs.address);
      expect(tenant.phoneNumber).toBe(tenantAttrs.phoneNumber);
      expect(tenant.defaultRegion).toBe(tenantAttrs.defaultRegion);
      expect(tenant.storageLocation).toBe(tenantAttrs.storageLocation);
      expect(tenant.isActive).toBe(true);
      expect(tenant.id).toBeInstanceOf(UUID);
      expect(tenant.createdAt).toBeInstanceOf(Date);
      expect(tenant.updatedAt).toBeInstanceOf(Date);
    });

    it('should set default values for optional fields', async () => {
      const minimalTenantAttrs = {
        tenantName: 'Minimal Tenant',
        contactEmail: null,
        address: null,
        phoneNumber: null,
        defaultRegion: null,
        storageLocation: null,
        isActive: true,
        createdBy: 'system'
      };

      const tenant = await tenantRepo.add(minimalTenantAttrs);

      expect(tenant.contactEmail).toBeNull();
      expect(tenant.address).toBeNull();
      expect(tenant.phoneNumber).toBeNull();
      expect(tenant.defaultRegion).toBeNull();
      expect(tenant.storageLocation).toBeNull();
      expect(tenant.isActive).toBe(true);
    });
  });

  describe('getById', () => {
    it('should get tenant by id', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const foundTenant = await tenantRepo.getById(addedTenant.id.attributes.value);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.tenantName).toBe(tenantAttrs.tenantName);
      expect(foundTenant?.id.attributes.value).toBe(addedTenant.id.attributes.value);
    });

    it('should return null when getting non-existent tenant', async () => {
      const nonExistentId = new UUID().attributes.value;
      const tenant = await tenantRepo.getById(nonExistentId);
      expect(tenant).toBeNull();
    });
  });

  describe('getByTenantName', () => {
    it('should get tenant by name', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const foundTenant = await tenantRepo.getByTenantName(tenantAttrs.tenantName);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.tenantName).toBe(tenantAttrs.tenantName);
      expect(foundTenant?.id.attributes.value).toBe(addedTenant.id.attributes.value);
    });

    it('should return null when getting by non-existent name', async () => {
      const tenant = await tenantRepo.getByTenantName('nonexistent-tenant');
      expect(tenant).toBeNull();
    });
  });

  describe('updateById', () => {
    it('should update a tenant', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);

      const updates = {
        tenantName: 'Updated Tenant',
        contactEmail: 'updated@test.com',
        address: 'Updated Address'
      };

      const updatedTenant = await tenantRepo.updateById(addedTenant.id.attributes.value, updates);

      expect(updatedTenant.tenantName).toBe(updates.tenantName);
      expect(updatedTenant.contactEmail).toBe(updates.contactEmail);
      expect(updatedTenant.address).toBe(updates.address);
      expect(updatedTenant.id.attributes.value).toBe(addedTenant.id.attributes.value);

      // Verify the update persisted
      const retrievedTenant = await tenantRepo.getById(addedTenant.id.attributes.value);
      expect(retrievedTenant?.tenantName).toBe(updates.tenantName);
    });

    it('should throw error when updating non-existent tenant', async () => {
      const nonExistentId = new UUID().attributes.value;
      await expect(tenantRepo.updateById(nonExistentId, { tenantName: 'New Name' }))
        .rejects.toThrow(CommonError);
    });
  });

  describe('enableModuleForTenant', () => {
    it('should enable a module for tenant', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID().attributes.value;

      await expect(tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: 'system'
      })).resolves.not.toThrow();

      // Verify module was enabled
      const modules = await tenantRepo.getModulesForTenant(addedTenant.id.attributes.value);
      const enabledModule = modules.find(m => m.id === moduleId);
      expect(enabledModule).toBeDefined();
      expect(enabledModule?.isActive).toBe(true);
    });
  });

  describe('getModulesForTenant', () => {
    it('should get all modules for a tenant', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID().attributes.value;

      // First enable a module
      await tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: 'system'
      });

      const modules = await tenantRepo.getModulesForTenant(addedTenant.id.attributes.value);
      expect(modules).toHaveLength(1);
      expect(modules[0].id).toBe(moduleId);
      expect(modules[0].isActive).toBe(true);
    });

    it('should return empty array for tenant with no modules', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);

      const modules = await tenantRepo.getModulesForTenant(addedTenant.id.attributes.value);
      expect(modules).toHaveLength(0);
    });
  });

  describe('activeModuleById and deactivateModuleById', () => {
    it('should activate and deactivate a module', async () => {
      const tenantAttrs = createTenantAttributes();
      const addedTenant = await tenantRepo.add(tenantAttrs);
      const moduleId = new UUID().attributes.value;

      // First enable the module
      await tenantRepo.enableModuleForTenant({
        tenantId: addedTenant.id,
        moduleId,
        enabledBy: 'system'
      });

      // Deactivate the module
      await tenantRepo.deactivateModuleById(
        addedTenant.id.attributes.value,
        moduleId,
        false
      );

      // Verify module is deactivated
      let modules = await tenantRepo.getModulesForTenant(addedTenant.id.attributes.value);
      expect(modules[0].isActive).toBe(false);

      // Activate the module
      await tenantRepo.activeModuleById(
        addedTenant.id.attributes.value,
        moduleId,
        true
      );

      // Verify module is activated
      modules = await tenantRepo.getModulesForTenant(addedTenant.id.attributes.value);
      expect(modules[0].isActive).toBe(true);
    });
  });

  describe('searchTenantsWithModules', () => {
    it('should search tenants and their modules', async () => {
      // Create two tenants with different modules
      const tenant1 = await tenantRepo.add(createTenantAttributes({
        tenantName: 'SearchTest Tenant 1',
        contactEmail: 'search1@test.com'
      }));

      const tenant2 = await tenantRepo.add(createTenantAttributes({
        tenantName: 'SearchTest Tenant 2',
        contactEmail: 'search2@test.com'
      }));

      const moduleId1 = new UUID().attributes.value;
      const moduleId2 = new UUID().attributes.value;

      // Enable modules for tenants
      await tenantRepo.enableModuleForTenant({
        tenantId: tenant1.id,
        moduleId: moduleId1,
        enabledBy: 'system'
      });

      await tenantRepo.enableModuleForTenant({
        tenantId: tenant2.id,
        moduleId: moduleId2,
        enabledBy: 'system'
      });

      // Search by tenant name
      const results1 = await tenantRepo.searchTenantsWithModules('SearchTest');
      expect(results1).toHaveLength(2);

      // Search by email
      const results2 = await tenantRepo.searchTenantsWithModules('search1@test.com');
      expect(results2).toHaveLength(1);
      expect(results2[0].tenantName).toBe('SearchTest Tenant 1');
      expect(results2[0].modules).toHaveLength(1);
      expect(results2[0].modules[0].moduleId).toBe(moduleId1);
    });

    it('should return empty array when no tenants match search', async () => {
      const results = await tenantRepo.searchTenantsWithModules('nonexistent');
      expect(results).toHaveLength(0);
    });
  });
});