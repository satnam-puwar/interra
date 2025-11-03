import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantAttributes } from '@domain/entities/tenant';
import { Tenant } from '@domain/entities/tenant';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgTenantRepo } from './pg-tenant-repo';
import { CamelCasePlugin } from 'kysely';

describe('PgTenantRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let tenantRepo: PgTenantRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;
  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

  afterAll(async () => {
    await pgContainer?.stop();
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
    tenantRepo = new PgTenantRepo(db);

    // First create the tenant that will be referenced by the user
    await db
      .insertInto('identity.tenants')
      .values({
        id: systemUserId,
        name: 'System Tenant1',
        contactEmail: 'system1@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        isPublic: false,
        externalAuthId: new UUID().attributes.value,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    // Then create the system user with the tenant reference
    await db
      .insertInto('identity.users')
      .values({
        id: systemUserId,
        authId: systemUserId,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        phoneNumber: '+1234567890',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.modules')
      .values([
        {
          id: 'fc43964a-c783-4d14-b0d8-511f14880995',
          name: 'Test Module 1',
          description: 'Test description',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
        {
          id: '2a8e5f3b-6d4c-4e9f-8b7a-1d2c3e4f5a6b',
          name: 'Test Module 2',
          description: 'Test description',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        },
      ])
      .onConflict(oc => oc.column('id').doNothing()) // Skip if already exists
      .execute();
  });

  function createMockTenant(overrides?: Partial<TenantAttributes>): Tenant {
    return Tenant.create(
      {
        name: 'Test Tenant',
        contactEmail: 'test@example.com',
        contactNumber: '+1234567890',
        address: '123 Test St, Test City',
        externalAuthId: new UUID(),
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('save', () => {
    it('should save a new tenant', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);

      expect(savedTenant).toBeInstanceOf(Tenant);
      expect(savedTenant.attributes.name).toBe(tenant.attributes.name);
      expect(savedTenant.attributes.contactEmail).toBe(tenant.attributes.contactEmail);
      expect(savedTenant.attributes.address).toBe(tenant.attributes.address);
      expect(savedTenant.attributes.contactNumber).toBe(tenant.attributes.contactNumber);
      expect(tenant.attributes.isActive).toBe(true);
      expect(tenant.attributes.isPublic).toBe(false);
      expect(tenant.id).toBeInstanceOf(UUID);
      expect(tenant.createdAt).toBeInstanceOf(Date);
      expect(tenant.updatedAt).toBeInstanceOf(Date);
    });

    it('should set default values for optional fields', async () => {
      const minimalTenantData = {
        name: 'Minimal Tenant',
        contactEmail: 'contact@minimal.com',
        address: null,
        contactNumber: null,
        createdBy: systemUserId,
      };

      const tenant = createMockTenant(minimalTenantData);
      const savedTenant = await tenantRepo.save(tenant);

      expect(savedTenant.attributes.contactEmail).toBe('contact@minimal.com');
      expect(savedTenant.attributes.address).toBeNull();
      expect(savedTenant.attributes.contactNumber).toBeNull();
      expect(tenant.attributes.isActive).toBe(true);
      expect(tenant.attributes.isPublic).toBe(false);
    });

    it('should save and update isPublic field correctly', async () => {
      // Create tenant with isPublic = false (default)
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);

      expect(savedTenant.attributes.isPublic).toBe(false);

      // Update tenant to be public
      savedTenant.setPublicStatus(true, new UUID(systemUserId));
      const updatedTenant = await tenantRepo.save(savedTenant);

      expect(updatedTenant.attributes.isPublic).toBe(true);

      // Retrieve and verify the update persisted
      const retrievedTenant = await tenantRepo.getById(updatedTenant.id);
      expect(retrievedTenant?.attributes.isPublic).toBe(true);

      // Update back to private
      if (retrievedTenant) {
        retrievedTenant.setPublicStatus(false, new UUID(systemUserId));
        const privateTenant = await tenantRepo.save(retrievedTenant);
        expect(privateTenant.attributes.isPublic).toBe(false);
      }
    });
  });

  describe('getById', () => {
    it('should get tenant by id', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const foundTenant = await tenantRepo.getById(savedTenant.id);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.attributes.name).toBe(tenant.attributes.name);
      expect(foundTenant?.id.attributes.value).toBe(savedTenant.id.attributes.value);
    });

    it('should return null when getting non-existent tenant', async () => {
      const nonExistentId = new UUID();
      const tenant = await tenantRepo.getById(nonExistentId);
      expect(tenant).toBeNull();
    });
  });

  describe('getByName', () => {
    it('should get tenant by name', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const foundTenant = await tenantRepo.getByName(tenant.attributes.name);

      expect(foundTenant).not.toBeNull();
      expect(foundTenant?.attributes.name).toBe(tenant.attributes.name);
      expect(foundTenant?.id.attributes.value).toBe(savedTenant.id.attributes.value);
    });

    it('should return null when getting by non-existent name', async () => {
      const tenant = await tenantRepo.getByName('nonexistent-tenant');
      expect(tenant).toBeNull();
    });
  });

  describe('save (update)', () => {
    it('should update an existing tenant', async () => {
      // First create and save a tenant
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);

      // Now load the tenant and modify it
      const loadedTenant = await tenantRepo.getById(savedTenant.id);
      expect(loadedTenant).not.toBeNull();

      // Update the tenant using domain methods
      const actorId = new UUID();
      loadedTenant!.renameTenant('Updated Tenant', actorId);
      loadedTenant!.updateContactDetails(
        'updated@test.com',
        '+9876543210',
        'Updated Address',
        actorId,
      );

      // Save the updated tenant
      const updatedTenant = await tenantRepo.save(loadedTenant!);

      expect(updatedTenant.attributes.name).toBe('Updated Tenant');
      expect(updatedTenant.attributes.contactEmail).toBe('updated@test.com');
      expect(updatedTenant.attributes.address).toBe('Updated Address');
      expect(updatedTenant.attributes.contactNumber).toBe('+9876543210');
      expect(updatedTenant.id.attributes.value).toBe(savedTenant.id.attributes.value);

      // Verify the update persisted
      const retrievedTenant = await tenantRepo.getById(updatedTenant.id);
      expect(retrievedTenant?.attributes.name).toBe('Updated Tenant');
    });
  });

  describe('enableModuleForTenant', () => {
    it('should enable a module for tenant', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID

      await expect(
        tenantRepo.enableModuleForTenant({
          tenantId: savedTenant.id,
          moduleId,
          enabledBy: new UUID(),
        }),
      ).resolves.not.toThrow();

      // Verify module was enabled
      const modules = await tenantRepo.getTenantModules(savedTenant.id);
      const enabledModule = modules.find(m => m.id.attributes.value === moduleId.attributes.value);
      expect(enabledModule).toBeDefined();
      expect(enabledModule?.isActive).toBe(true);
    });
  });

  describe('getTenantModules', () => {
    it('should get all modules for a tenant', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID

      // First enable a module
      await tenantRepo.enableModuleForTenant({
        tenantId: savedTenant.id,
        moduleId,
        enabledBy: new UUID(),
      });

      const modules = await tenantRepo.getTenantModules(savedTenant.id);
      expect(modules).toHaveLength(1);
      expect(modules[0].id.attributes.value).toBe(moduleId.attributes.value);
      expect(modules[0].isActive).toBe(true);
    });

    it('should return empty array for tenant with no modules', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);

      const modules = await tenantRepo.getTenantModules(savedTenant.id);
      expect(modules).toHaveLength(0);
    });
  });

  describe('activateModuleById and deactivateModuleById', () => {
    it('should activate and deactivate a module', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const moduleId = new UUID('fc43964a-c783-4d14-b0d8-511f14880995'); // Use existing module ID
      const actorId = new UUID(systemUserId);

      // First enable the module
      await tenantRepo.enableModuleForTenant({
        tenantId: savedTenant.id,
        moduleId,
        enabledBy: new UUID(),
      });

      // Deactivate the module
      await tenantRepo.setTenantModuleStatus({
        tenant_id: savedTenant.id,
        module_id: moduleId,
        status: false,
        actorId,
      });

      // Verify module is deactivated
      let modules = await tenantRepo.getTenantModules(savedTenant.id);
      expect(modules[0].isActive).toBe(false);

      // Activate the module
      await tenantRepo.setTenantModuleStatus({
        tenant_id: savedTenant.id,
        module_id: moduleId,
        status: true,
        actorId,
      });

      // Verify module is activated
      modules = await tenantRepo.getTenantModules(savedTenant.id);
      expect(modules[0].isActive).toBe(true);
    });

    it('activating a module creates tenant_modules record when missing', async () => {
      const tenant = createMockTenant();
      const savedTenant = await tenantRepo.save(tenant);
      const moduleId = new UUID('2a8e5f3b-6d4c-4e9f-8b7a-1d2c3e4f5a6b');

      // Ensure no modules exist initially
      let modules = await tenantRepo.getTenantModules(savedTenant.id);
      expect(modules).toHaveLength(0);

      // Activate without prior enable
      await tenantRepo.setTenantModuleStatus({
        tenant_id: savedTenant.id,
        module_id: moduleId,
        status: true,
        actorId: new UUID(systemUserId),
      });

      modules = await tenantRepo.getTenantModules(savedTenant.id);
      const added = modules.find(m => m.id.attributes.value === moduleId.attributes.value);
      expect(added).toBeDefined();
      expect(added?.isActive).toBe(true);
    });
  });

  describe('searchTenantsWithModules', () => {
    it('should search tenants and their modules', async () => {
      // Use the modules that were already created in beforeEach
      const moduleId1 = new UUID('fc43964a-c783-4d14-b0d8-511f14880995');
      const moduleId2 = new UUID('2a8e5f3b-6d4c-4e9f-8b7a-1d2c3e4f5a6b');

      // Create two tenants
      const tenantData1 = {
        name: 'SearchTest Tenant 1',
        contactEmail: 'search1@test.com',
        externalAuthId: new UUID(),
        createdBy: systemUserId,
      };
      const tenant1Entity = Tenant.create(
        tenantData1,
        new UUID(systemUserId),
        new UUID(systemUserId),
      );
      const tenant1 = await tenantRepo.save(tenant1Entity);

      const tenantData2 = {
        name: 'SearchTest Tenant 2',
        contactEmail: 'search2@test.com',
        externalAuthId: new UUID(),
        createdBy: systemUserId,
      };
      const tenant2Entity = Tenant.create(
        tenantData2,
        new UUID(systemUserId),
        new UUID(systemUserId),
      );
      const tenant2 = await tenantRepo.save(tenant2Entity);

      // Enable existing modules for tenants
      await tenantRepo.enableModuleForTenant({
        tenantId: tenant1.id,
        moduleId: moduleId1,
        enabledBy: new UUID(),
      });

      await tenantRepo.enableModuleForTenant({
        tenantId: tenant2.id,
        moduleId: moduleId2,
        enabledBy: new UUID(),
      });

      // Search by tenant name
      const results1 = await tenantRepo.searchTenantsWithModules({
        filters: { search: 'SearchTest' },
      });
      expect(results1.tenants).toHaveLength(2);

      // Search by email
      const results2 = await tenantRepo.searchTenantsWithModules({
        filters: { search: 'search1@test.com' },
      });
      expect(results2.tenants).toHaveLength(1);
      expect(results2.tenants[0].name).toBe('SearchTest Tenant 1');
      expect(results2.tenants[0].modules).toHaveLength(1);
      expect(results2.tenants[0].modules[0].id).toBe(moduleId1.attributes.value);
    });

    it('should return empty array when no tenants match search', async () => {
      const results = await tenantRepo.searchTenantsWithModules({
        filters: { search: 'nonexistent' },
      });
      expect(results.tenants).toHaveLength(0);
    });
  });
});
