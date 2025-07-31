import { describe, it, beforeEach, expect, vi, type Mock } from 'vitest';
import { TenantService } from './tenant';
import type { Tenant } from '@domain/entities';
import { User } from '@domain/entities';
import type { ITenantRepository, IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import type { TenantPayload } from '@domain/interfaces/tenant-service';

function createMockTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: new UUID(),
    name: 'Test Tenant',
    contactEmail: 'contact@test.com',
    contactNumber: '+1234567890',
    address: '123 Test St',
    isActive: true,
    createdBy: 'system',
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    attributes: {
      name: 'Test Tenant',
      contactEmail: 'contact@test.com',
      contactNumber: '+1234567890',
      address: '123 Test St',
      isActive: true,
      createdBy: 'system'
    },
    ...overrides,
  } as Tenant;
}

interface MockedTenantRepo extends ITenantRepository {
  add: Mock;
  getById: Mock;
  getByName: Mock;
  update: Mock;
  enableModuleForTenant: Mock;
  getTenantModules: Mock;
  activeModuleById: Mock;
  deactivateModuleById: Mock;
  searchTenantsWithModules: Mock;
}

interface MockedUserRepo extends IUserRepository {
  add: Mock;
  getById: Mock;
  getByAuthId: Mock;
  getByEmail: Mock;
  getByUsername: Mock;
  update: Mock;
}

interface MockedAuthRepo extends ExternalAuthRepository {
  createAuthExternalUser: Mock;
  getAuthUrl: Mock;
  exchangeCodeForTokens: Mock;
  decodeIdToken: Mock;
}

function mockTenantRepo(): MockedTenantRepo {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    update: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getTenantModules: vi.fn(),
    activeModuleById: vi.fn(),
    deactivateModuleById: vi.fn(),
    searchTenantsWithModules: vi.fn()
  } as MockedTenantRepo;
}

function mockUserRepo(): MockedUserRepo {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    update: vi.fn(),
  };
}

function mockExternalAuthRepo(): MockedAuthRepo {
  return {
    createAuthExternalUser: vi.fn(),
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
  } as MockedAuthRepo;
}

describe('TenantService', () => {
  let tenantRepo: MockedTenantRepo;
  let userRepo: MockedUserRepo;
  let externalAuthRepo: MockedAuthRepo;
  let service: TenantService;

  beforeEach(() => {
    tenantRepo = mockTenantRepo();
    userRepo = mockUserRepo();
    externalAuthRepo = mockExternalAuthRepo();
    service = new TenantService(tenantRepo, userRepo, externalAuthRepo);
  });

  describe('createTenant', () => {
    it('creates a tenant with initial admin user', async () => {
      const tenant = createMockTenant();
      const mockUser = new User(
        {
          authId: new UUID(),
          tenantId: tenant.id,
          firstName: 'Admin',
          middleName: null,
          lastName: 'User',
          email: 'admin@newtenant.com',
          username: 'admin',
          mfaName: null,
          mfaEnabled: false,
          isSystemApplicationUser: false,
          isActive: true,
          createdBy: 'system'
        },
        new UUID(),
        new Date(),
        new Date()
      );

      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [new UUID().attributes.value, new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User'
        },
        createdBy: 'system'
      };

      // Mock repository responses
      tenantRepo.add.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID().attributes.value,
        email: payload.initialAdmin.email
      });
      userRepo.add.mockResolvedValue(mockUser);
      tenantRepo.enableModuleForTenant.mockResolvedValue(undefined);

      const result = await service.createTenant(payload);

      expect(result).toBeDefined();
      expect(tenantRepo.add).toHaveBeenCalledTimes(1);
      expect(userRepo.add).toHaveBeenCalledTimes(1);
      expect(tenantRepo.enableModuleForTenant).toHaveBeenCalledTimes(2);
    });
  });

  describe('activateTenant', () => {
    it('activates an inactive tenant', async () => {
      const inactiveTenant = createMockTenant({ isActive: false });
      const activatedTenant = createMockTenant({ isActive: true });

      tenantRepo.update.mockResolvedValue(activatedTenant);

      const result = await service.activateTenant(inactiveTenant.id.attributes.value);

      expect(result.isActive).toBe(true);
      expect(tenantRepo.update).toHaveBeenCalledWith(
        inactiveTenant.id,
        { isActive: true }
      );
    });
  });

  describe('deactivateTenant', () => {
    it('deactivates an active tenant', async () => {
      const activeTenant = createMockTenant({ isActive: true });
      const deactivatedTenant = createMockTenant({ isActive: false });

      tenantRepo.update.mockResolvedValue(deactivatedTenant);

      const result = await service.deactivateTenant(activeTenant.id.attributes.value);

      expect(result.isActive).toBe(false);
      expect(tenantRepo.update).toHaveBeenCalledWith(
        activeTenant.id,
        { isActive: false }
      );
    });
  });

  describe('activateTenantModule', () => {
    it('activates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = new UUID();
      const modules = [
        { id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: true }
      ];

      tenantRepo.activeModuleById.mockResolvedValue(undefined);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      const result = await service.activateTenantModule(
        tenant.id.attributes.value,
        moduleId.attributes.value
      );

      expect(result).toEqual(modules);
      expect(tenantRepo.activeModuleById).toHaveBeenCalledWith(
        tenant.id,
        moduleId,
        true
      );
    });
  });

  describe('deactivateTenantModule', () => {
    it('deactivates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = new UUID();
      const modules = [
        { id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: false }
      ];

      tenantRepo.deactivateModuleById.mockResolvedValue(undefined);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      const result = await service.deactivateTenantModule(
        tenant.id.attributes.value,
        moduleId.attributes.value
      );

      expect(result).toEqual(modules);
      expect(tenantRepo.deactivateModuleById).toHaveBeenCalledWith(
        tenant.id,
        moduleId,
        false
      );
    });
  });
});