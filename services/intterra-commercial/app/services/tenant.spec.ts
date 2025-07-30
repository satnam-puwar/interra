import { describe, it, beforeEach, expect, vi, type Mock } from 'vitest';
import { TenantService } from './tenant';
import type { Tenant, User } from '@domain/entities';
import type { ITenantRepository, IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import type { TenantPayload } from '@domain/interfaces/tenant-service';

function createMockTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: new UUID(),
    tenantName: 'Test Tenant',
    contactEmail: 'contact@test.com',
    phoneNumber: '+1234567890',
    address: '123 Test St',
    defaultRegion: 'US-EAST',
    storageLocation: 'test-storage',
    isActive: true,
    createdBy: 'system',
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    attributes: {
      tenantName: 'Test Tenant',
      contactEmail: 'contact@test.com',
      phoneNumber: '+1234567890',
      address: '123 Test St',
      defaultRegion: 'US-EAST',
      storageLocation: 'test-storage',
      isActive: true,
      createdBy: 'system'
    },
    ...overrides,
  } as Tenant;
}

interface MockedTenantRepo extends ITenantRepository {
  add: Mock;
  getById: Mock;
  getByTenantName: Mock;
  updateById: Mock;
  enableModuleForTenant: Mock;
  getModulesForTenant: Mock;
  activeModuleById: Mock;
  deactivateModuleById: Mock;
  searchTenantsWithModules: Mock;
}

interface MockedUserRepo extends IUserRepository {
  add: Mock;
  getById: Mock;
  getByAuthId: Mock;
  getByEmail: Mock;
  getByUserName: Mock;
  updateById: Mock;
  userRoleAssign: Mock;
  userTenantAssign: Mock;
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
    getByTenantName: vi.fn(),
    updateById: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getModulesForTenant: vi.fn(),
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
    getByUserName: vi.fn(),
    updateById: vi.fn(),
    userRoleAssign: vi.fn(),
    userTenantAssign: vi.fn(),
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
      const mockUser = {
        id: new UUID(),
        email: 'admin@newtenant.com',
        attributes: {
          email: 'admin@newtenant.com',
          username: 'admin'
        }
      } as User;
      
      const payload: TenantPayload = {
        tenantName: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: ['module1', 'module2'],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          userName: 'admin',
          firstName: 'Admin',
          lastName: 'User'
        },
        createdBy: 'system'
      };
  
      // Mock repository responses
      tenantRepo.getByTenantName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUserName.mockResolvedValue(null);
      tenantRepo.add.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: 'auth123',
        email: payload.initialAdmin!.email
      });
      userRepo.add.mockResolvedValue(mockUser); // Add this line
      tenantRepo.enableModuleForTenant.mockResolvedValue(undefined);
  
      const result = await service.createTenant(payload);
  
      expect(result).toBeDefined();
      expect(tenantRepo.add).toHaveBeenCalledTimes(1);
      expect(userRepo.add).toHaveBeenCalledTimes(1);
      expect(tenantRepo.enableModuleForTenant).toHaveBeenCalledTimes(2);
      expect(userRepo.userTenantAssign).toHaveBeenCalledTimes(1);
      expect(userRepo.userRoleAssign).toHaveBeenCalledTimes(1);
    });

    it('throws error if tenant name already exists', async () => {
      const existingTenant = createMockTenant();
      tenantRepo.getByTenantName.mockResolvedValue(existingTenant);

      const payload: TenantPayload = {
        tenantName: existingTenant.tenantName,
        contactEmail: 'new@tenant.com',
        modules: [],
        createdBy: 'system'
      };

      await expect(service.createTenant(payload))
        .rejects
        .toThrow(`Tenant name '${payload.tenantName}' already exists.`);
    });

    it('throws error if admin email already exists', async () => {
      const existingUser = {
        id: new UUID(),
        email: 'admin@existing.com',
        username: 'existing',
        attributes: {
          email: 'admin@existing.com',
          username: 'existing'
        }
      } as User;

      tenantRepo.getByTenantName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(existingUser);

      const payload: TenantPayload = {
        tenantName: 'New Tenant',
        contactEmail: 'contact@newtenant.com',
        modules: [],
        initialAdmin: {
          email: existingUser.email,
          temporaryPassword: 'tempPass123',
          userName: 'newadmin',
          firstName: 'Admin',
          lastName: 'User'
        },
        createdBy: 'system'
      };

      await expect(service.createTenant(payload))
        .rejects
        .toThrow(`User with email '${existingUser.email}' already exists.`);
    });
  });

  describe('activateTenant', () => {
    it('activates an inactive tenant', async () => {
      const inactiveTenant = createMockTenant({ isActive: false });
      const activatedTenant = createMockTenant({ isActive: true });

      tenantRepo.updateById.mockResolvedValue(activatedTenant);

      const result = await service.activateTenant(inactiveTenant.id.attributes.value);

      expect(result.isActive).toBe(true);
      expect(tenantRepo.updateById).toHaveBeenCalledWith(
        inactiveTenant.id.attributes.value,
        { isActive: true }
      );
    });
  });

  describe('deactivateTenant', () => {
    it('deactivates an active tenant', async () => {
      const activeTenant = createMockTenant({ isActive: true });
      const deactivatedTenant = createMockTenant({ isActive: false });

      tenantRepo.updateById.mockResolvedValue(deactivatedTenant);

      const result = await service.deactivateTenant(activeTenant.id.attributes.value);

      expect(result.isActive).toBe(false);
      expect(tenantRepo.updateById).toHaveBeenCalledWith(
        activeTenant.id.attributes.value,
        { isActive: false }
      );
    });
  });

  describe('activateTenantModule', () => {
    it('activates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = 'module1';
      const modules = [
        { id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: true }
      ];

      tenantRepo.activeModuleById.mockResolvedValue(undefined);
      tenantRepo.getModulesForTenant.mockResolvedValue(modules);

      const result = await service.activateTenantModule(
        tenant.id.attributes.value,
        moduleId
      );

      expect(result).toEqual(modules);
      expect(tenantRepo.activeModuleById).toHaveBeenCalledWith(
        tenant.id.attributes.value,
        moduleId,
        true
      );
    });
  });

  describe('deactivateTenantModule', () => {
    it('deactivates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = 'module1';
      const modules = [
        { id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: false }
      ];

      tenantRepo.deactivateModuleById.mockResolvedValue(undefined);
      tenantRepo.getModulesForTenant.mockResolvedValue(modules);

      const result = await service.deactivateTenantModule(
        tenant.id.attributes.value,
        moduleId
      );

      expect(result).toEqual(modules);
      expect(tenantRepo.deactivateModuleById).toHaveBeenCalledWith(
        tenant.id.attributes.value,
        moduleId,
        false
      );
    });
  });
});