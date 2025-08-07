import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { TenantService } from './tenant';
import { Tenant, type TenantAttributes } from '@domain/entities';
import { User } from '@domain/entities';
import { Role } from '@domain/entities';
import type { IOauth2Repository, ITenantRepository, IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantPayload } from '@domain/interfaces/tenant-service';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IUserRoleRepository } from '@domain/interfaces/user-role-repo';

function createMockTenant(overrides: Partial<TenantAttributes> = {}): Tenant {
  const attributes: TenantAttributes = {
    name: 'Test Tenant',
    contactEmail: 'contact@test.com',
    contactNumber: '+1234567890',
    address: '123 Test St',
    isActive: true,
    ...overrides,
  };

  return new Tenant(
    attributes,
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID()
    }
  );
}

function mockTenantRepo(): MockedObject<ITenantRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    delete: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getTenantModules: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    searchTenantsWithModules: vi.fn()
  };
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
  };
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getAdminRolesByTenant: vi.fn(),
    getRolesByNames: vi.fn(),
  };
}

function mockUserRoleRepo(): MockedObject<IUserRoleRepository> {
  return {
    saveUserRoles: vi.fn(),
    getUserRoles: vi.fn(),
    removeUserRoles: vi.fn(),
  };
}

function mockExternalAuthRepo(): MockedObject<IOauth2Repository> {
  return {
    createAuthExternalUser: vi.fn(),
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
  };
}

describe('TenantService', () => {
  let tenantRepo: MockedObject<ITenantRepository>;
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let userRoleRepo: MockedObject<IUserRoleRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let service: TenantService;

  beforeEach(() => {
    tenantRepo = mockTenantRepo();
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    userRoleRepo = mockUserRoleRepo();
    externalAuthRepo = mockExternalAuthRepo();
    service = new TenantService(tenantRepo, userRepo, externalAuthRepo, roleRepo, userRoleRepo);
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
          isActive: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID()
        }
      );

      // Mock admin roles that will be returned by getRolesByNames
      const moduleId = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const mockAdminRoles = [
        Role.create({
          name: 'User Admin',
          description: 'User administration role',
          moduleId: moduleId,
          isActive: true
        }, createdBy, updatedBy),
        Role.create({
          name: 'Role Admin',
          description: 'Role administration role',
          moduleId: moduleId,
          isActive: true
        }, createdBy, updatedBy),
        Role.create({
          name: 'Tenant Admin',
          description: 'Tenant administration role',
          moduleId: moduleId,
          isActive: true
        }, createdBy, updatedBy)
      ];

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
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value
      };

      // Mock repository responses
      tenantRepo.getByName.mockResolvedValue(null); // No existing tenant
      userRepo.getByEmail.mockResolvedValue(null); // No existing user with email
      userRepo.getByUsername.mockResolvedValue(null); // No existing user with username
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.enableModuleForTenant.mockResolvedValue(undefined);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: mockUser.attributes.authId.attributes.value,
        email: mockUser.attributes.email
      });
      roleRepo.getRolesByNames.mockResolvedValue(mockAdminRoles); // Mock the admin roles
      userRepo.save.mockResolvedValue(mockUser);
      userRoleRepo.saveUserRoles.mockResolvedValue(undefined);

      const result = await service.createTenant(payload);

      expect(result).toBeDefined();
      expect(tenantRepo.getByName).toHaveBeenCalledWith('New Tenant');
      expect(userRepo.getByEmail).toHaveBeenCalledWith('admin@newtenant.com');
      expect(userRepo.getByUsername).toHaveBeenCalledWith('admin');
      expect(tenantRepo.save).toHaveBeenCalledTimes(1);
      expect(roleRepo.getRolesByNames).toHaveBeenCalledWith(
        ['User Admin', 'Role Admin', 'Tenant Admin'],
        expect.any(UUID)
      );
      expect(userRepo.save).toHaveBeenCalledTimes(1);
      expect(userRoleRepo.saveUserRoles).toHaveBeenCalledWith(
        expect.any(UUID),
        mockAdminRoles,
        expect.any(UUID)
      );
      expect(tenantRepo.enableModuleForTenant).toHaveBeenCalledTimes(2);
    });

    it('throws error when admin roles are not found', async () => {
      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User'
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value
      };

      const tenant = createMockTenant();

      // Mock successful validation but no roles found
      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      tenantRepo.save.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID().attributes.value,
        email: payload.initialAdmin.email
      });
      roleRepo.getRolesByNames.mockResolvedValue([]); // Empty roles array

      await expect(service.createTenant(payload)).rejects.toThrow('Required admin roles not found for tenant');
    });

    it('throws error when admin roles are undefined', async () => {
      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User'
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value
      };

      const tenant = createMockTenant();

      // Mock successful validation but undefined roles
      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      tenantRepo.save.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID().attributes.value,
        email: payload.initialAdmin.email
      });
      roleRepo.getRolesByNames.mockResolvedValue([]); // Undefined roles

      await expect(service.createTenant(payload)).rejects.toThrow('Required admin roles not found for tenant');
    });
  });

  describe('activateTenant', () => {
    it('activates an inactive tenant', async () => {
      const inactiveTenant = createMockTenant({ isActive: false });
      const activatedTenant = createMockTenant({ isActive: true });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(inactiveTenant);
      tenantRepo.save.mockResolvedValue(activatedTenant);

      await service.setTenantStatus(inactiveTenant.id.attributes.value, true, actorId);

      expect(tenantRepo.save).toHaveBeenCalledWith(inactiveTenant);
    });
  });

  describe('deactivateTenant', () => {
    it('deactivates an active tenant', async () => {
      const activeTenant = createMockTenant({ isActive: true });
      const deactivatedTenant = createMockTenant({ isActive: false });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(activeTenant);
      tenantRepo.save.mockResolvedValue(deactivatedTenant);

      await service.setTenantStatus(activeTenant.id.attributes.value, false, actorId);

      expect(tenantRepo.save).toHaveBeenCalledWith(activeTenant);
    });
  });

  describe('activateTenantModule', () => {
    it('activates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = new UUID();
      const modules = [
        { id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: true }
      ];

      tenantRepo.setTenantModuleStatus.mockResolvedValue(undefined);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      await service.setTenantModuleStatus(
        tenant.id.attributes.value,
        moduleId.attributes.value,
        true
      );

      expect(tenantRepo.setTenantModuleStatus).toHaveBeenCalledWith(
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

      tenantRepo.setTenantModuleStatus.mockResolvedValue(undefined);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      await service.setTenantModuleStatus(
        tenant.id.attributes.value,
        moduleId.attributes.value,
        false
      );

      expect(tenantRepo.setTenantModuleStatus).toHaveBeenCalledWith(
        tenant.id,
        moduleId,
        false
      );
    });
  });
});