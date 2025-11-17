import { Role, Tenant, User, type TenantAttributes } from '@domain/entities';
import type {
  IDefaultPasswordRepository,
  IModuleService,
  IOauth2Repository,
  IPasswordRepository,
  ITenantRepository,
  IUserRepository,
} from '@domain/interfaces';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { TenantListQuery, TenantPayload, UpdateTenantPayload } from '@domain/interfaces/tenant-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAuthorizationService,
  createMockOauth2Repository,
  createMockRoleRepository,
  createMockTenantRepository,
  createMockUserRepository,
  createMockPasswordValidationService,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantService, transformToDTO } from './tenant';
import type { PasswordValidationService } from './password-validation.service';

function createMockTenant(overrides: Partial<TenantAttributes> = {}): Tenant {
  const attributes: TenantAttributes = {
    name: 'Test Tenant',
    contactEmail: 'contact@test.com',
    contactNumber: '+1234567890',
    address: '123 Test St',
    isActive: true,
    isPublic: false,
    externalAuthId: new UUID(),
    ...overrides,
  };

  return new Tenant(attributes, {
    id: new UUID(),
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: new UUID(),
    updatedBy: new UUID(),
  });
}

describe('TenantService', () => {
  let authz: MockedObject<IAuthorizationService>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let passwordRepo: MockedObject<IPasswordRepository>;
  let defaultPasswordRepo: MockedObject<IDefaultPasswordRepository>;
  let moduleService: MockedObject<IModuleService>;
  let passwordValidationService: MockedObject<PasswordValidationService>;
  let service: TenantService;

  beforeEach(() => {
    authz = createMockAuthorizationService();
    tenantRepo = createMockTenantRepository();
    userRepo = createMockUserRepository();
    roleRepo = createMockRoleRepository();
    externalAuthRepo = createMockOauth2Repository();

    // Provide simple mocks for the additional dependencies required by the current
    // TenantService constructor (password repos and module service). Tests only
    // require a few methods to be present; we default to sensible no-op mocks
    // and allow individual tests to override behaviour via jest/vitest mocks.
    passwordRepo = {
      getByTenantId: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue({
        id: new UUID(),
        attributes: {
          tenantId: new UUID(),
          minLength: 8,
          maxLength: null,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false, count: 0 },
          maxAge: { enabled: false, days: null },
          minAge: { enabled: false, days: null },
          requireChangeOnFirstLogin: false,
        },
      }),
      delete: vi.fn().mockResolvedValue(undefined),
    } as any;

    defaultPasswordRepo = {
      get: vi.fn().mockResolvedValue({
        attributes: {
          minLength: 8,
          maxLength: 256,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          history: { enabled: false, count: 0 },
          maxAge: { enabled: false, days: null },
          minAge: { enabled: false, days: null },
          requireChangeOnFirstLogin: false,
        },
      }),
    } as any;

    moduleService = {
      getModuleById: vi.fn().mockResolvedValue({ id: new UUID(), name: 'Module', description: null, isActive: true }),
    } as any;

    passwordValidationService = createMockPasswordValidationService();

    service = new TenantService(
      authz,
      tenantRepo,
      userRepo,
      externalAuthRepo,
      roleRepo,
      passwordValidationService,
      moduleService,
      passwordRepo,
      defaultPasswordRepo,
    );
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
          phoneNumber: '+1234567890',
          isActive: true,
          emailVerified: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );

      // Mock admin roles that will be returned by getRolesByNames
      const moduleId = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const mockAdminRoles = [
        Role.create(
          {
            name: 'User Admin',
            description: 'User administration role',
            moduleId: moduleId,
            isActive: true,
          },
          createdBy,
          updatedBy,
        ),
        Role.create(
          {
            name: 'Role Admin',
            description: 'Role administration role',
            moduleId: moduleId,
            isActive: true,
          },
          createdBy,
          updatedBy,
        ),
        Role.create(
          {
            name: 'Tenant Admin',
            description: 'Tenant administration role',
            moduleId: moduleId,
            isActive: true,
          },
          createdBy,
          updatedBy,
        ),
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
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      const assignedModules = [
        {
          id: new UUID(payload.modules[0]),
          name: 'Module A',
          description: 'Desc A',
          isActive: true,
        },
        {
          id: new UUID(payload.modules[1]),
          name: 'Module B',
          description: 'Desc B',
          isActive: true,
        },
      ];

      // Mock repository responses
      tenantRepo.getByName.mockResolvedValue(null); // No existing tenant
      userRepo.getByEmail.mockResolvedValue(null); // No existing user with email
      userRepo.getByUsername.mockResolvedValue(null); // No existing user with username
      const externalTenantId = new UUID();
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: externalTenantId,
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.enableModuleForTenant.mockResolvedValue(undefined);
      tenantRepo.getTenantModules.mockResolvedValue(assignedModules);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: mockUser.attributes.authId,
        email: mockUser.attributes.email,
      } as any);
      roleRepo.getRolesByModules.mockResolvedValue(mockAdminRoles); // Mock the admin roles
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createTenant(payload);

      expect(result).toBeDefined();
      expect(tenantRepo.getByName).toHaveBeenCalledWith('New Tenant');
      expect(userRepo.getByEmail).toHaveBeenCalledWith('admin@newtenant.com');
      expect(userRepo.getByUsername).toHaveBeenCalledWith('admin');
      expect(externalAuthRepo.createExternalTenant).toHaveBeenCalledWith(
        'New Tenant',
        expect.objectContaining({
          minLength: 8,
          maxLength: null,
          requireUppercase: false,
          requireLowercase: false,
          requireNumber: false,
          requireSpecialChar: false,
          enforceHistory: false,
          historyCount: null,
          enableMaxAge: false,
          maxAgeDays: null,
          enableMinAge: false,
          minAgeDays: null,
          requireChangeOnFirstLogin: false,
        }),
      );
      expect(tenantRepo.save).toHaveBeenCalledTimes(1);
      // Ensure externalAuthId set from external tenant id
      const createdTenant: Tenant = tenantRepo.save.mock.calls[0][0];
      expect(createdTenant.attributes.externalAuthId).toBe(externalTenantId);
      // Ensure external user created for that tenant
      expect(externalAuthRepo.createAuthExternalUser).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: externalTenantId }),
      );
      expect(tenantRepo.getTenantModules).toHaveBeenCalledWith(tenant.id);
      expect(roleRepo.getRolesByModules).toHaveBeenCalledWith(
        expect.arrayContaining([assignedModules[0].id, assignedModules[1].id]),
        tenant.id,
      );
      expect(userRepo.save).toHaveBeenCalledTimes(1);
      const savedUser: User = userRepo.save.mock.calls[0][0];
      expect(savedUser.roles).toHaveLength(3);
      expect(savedUser.roles.map(r => r.attributes.name)).toEqual(
        expect.arrayContaining(['User Admin', 'Role Admin', 'Tenant Admin']),
      );
      expect(tenantRepo.enableModuleForTenant).toHaveBeenCalledTimes(2);
    });

    it('throws error when admin roles are not found', async () => {
      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [new UUID().attributes.value, new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      const tenant = createMockTenant();
      const assignedModules = [
        { id: new UUID(payload.modules[0]), name: 'M1', description: null, isActive: true },
        { id: new UUID(payload.modules[1]), name: 'M2', description: null, isActive: true },
      ];

      // Mock successful validation but no roles found
      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.getTenantModules.mockResolvedValue(assignedModules);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID(),
        email: payload.initialAdmin.email,
      } as any);
      roleRepo.getRolesByModules.mockResolvedValue([]); // Empty roles array

      await expect(service.createTenant(payload)).rejects.toThrow('No roles found for the assigned modules');
    });

    it('throws error when admin roles are undefined', async () => {
      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      const tenant = createMockTenant();
      const assignedModules = [{ id: new UUID(payload.modules[0]), name: 'M1', description: null, isActive: true }];

      // Mock successful validation but undefined roles
      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.getTenantModules.mockResolvedValue(assignedModules);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID(),
        email: payload.initialAdmin.email,
      } as any);
      roleRepo.getRolesByModules.mockResolvedValue(undefined as any);

      await expect(service.createTenant(payload)).rejects.toThrow('No roles found for the assigned modules');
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

  describe('setTenantPublicStatus', () => {
    it('enables public status for a tenant', async () => {
      const privateTenant = createMockTenant({ isPublic: false });
      const publicTenant = createMockTenant({ isPublic: true });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(privateTenant);
      tenantRepo.save.mockResolvedValue(publicTenant);

      await service.setTenantPublicStatus(privateTenant.id.attributes.value, true, actorId);

      expect(tenantRepo.getById).toHaveBeenCalledWith(privateTenant.id);
      expect(tenantRepo.save).toHaveBeenCalledWith(privateTenant);
      expect(privateTenant.attributes.isPublic).toBe(true);
    });

    it('disables public status for a tenant', async () => {
      const publicTenant = createMockTenant({ isPublic: true });
      const privateTenant = createMockTenant({ isPublic: false });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(publicTenant);
      tenantRepo.save.mockResolvedValue(privateTenant);

      await service.setTenantPublicStatus(publicTenant.id.attributes.value, false, actorId);

      expect(tenantRepo.getById).toHaveBeenCalledWith(publicTenant.id);
      expect(tenantRepo.save).toHaveBeenCalledWith(publicTenant);
      expect(publicTenant.attributes.isPublic).toBe(false);
    });

    it('throws NotFoundError when tenant does not exist', async () => {
      const tenantId = new UUID().attributes.value;
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(null);

      await expect(service.setTenantPublicStatus(tenantId, true, actorId)).rejects.toThrow(NotFoundError);
      await expect(service.setTenantPublicStatus(tenantId, true, actorId)).rejects.toThrow(
        `Tenant with ID ${tenantId} not found`,
      );

      expect(tenantRepo.getById).toHaveBeenCalledWith(expect.any(UUID));
      expect(tenantRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('activateTenantModule', () => {
    it('activates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = new UUID();
      const modules = [{ id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: true }];

      tenantRepo.setTenantModuleStatus.mockResolvedValue(undefined as any);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      const actorId = new UUID();
      const testPrincipal: Principal = {
        authenticated: true,
        userId: actorId,
        tenantId: tenant.id,
      } as Principal;

      await service.setTenantModuleStatus(
        {
          tenant_id: tenant.id,
          module_id: moduleId,
          status: true,
          actorId,
        },
        testPrincipal,
      );

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        testPrincipal,
        'tenant-module:update',
        expect.objectContaining({
          kind: 'tenant-module',
          tenant: testPrincipal.tenantId,
        }),
      );
      expect(tenantRepo.setTenantModuleStatus).toHaveBeenCalledWith({
        tenant_id: tenant.id,
        module_id: moduleId,
        status: true,
        actorId,
      });
    });
  });

  describe('deactivateTenantModule', () => {
    it('deactivates a module for a tenant', async () => {
      const tenant = createMockTenant();
      const moduleId = new UUID();
      const modules = [{ id: moduleId, name: 'Module 1', description: null, isCoreModule: false, isActive: false }];

      tenantRepo.setTenantModuleStatus.mockResolvedValue(undefined as any);
      tenantRepo.getTenantModules.mockResolvedValue(modules);

      const actorId = new UUID();
      const testPrincipal: Principal = {
        authenticated: true,
        userId: actorId,
        tenantId: tenant.id,
      } as Principal;

      await service.setTenantModuleStatus(
        {
          tenant_id: tenant.id,
          module_id: moduleId,
          status: false,
          actorId,
        },
        testPrincipal,
      );

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        testPrincipal,
        'tenant-module:update',
        expect.objectContaining({
          kind: 'tenant-module',
          tenant: testPrincipal.tenantId,
        }),
      );
      expect(tenantRepo.setTenantModuleStatus).toHaveBeenCalledWith({
        tenant_id: tenant.id,
        module_id: moduleId,
        status: false,
        actorId,
      });
    });
  });

  describe('getTenantById', () => {
    it('returns tenant when found', async () => {
      const tenant = createMockTenant();
      const tenantId = tenant.id.attributes.value;

      tenantRepo.getById.mockResolvedValue(tenant);

      const result = await service.getTenantById(tenantId);

      expect(result).toBe(tenant);
      expect(tenantRepo.getById).toHaveBeenCalledWith(new UUID(tenantId));
    });

    it('returns null when tenant not found', async () => {
      const tenantId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(null);

      const result = await service.getTenantById(tenantId);

      expect(result).toBeNull();
      expect(tenantRepo.getById).toHaveBeenCalledWith(new UUID(tenantId));
    });

    it('handles invalid UUID gracefully', async () => {
      const invalidId = 'invalid-uuid';

      await expect(service.getTenantById(invalidId)).rejects.toThrow();
    });
  });

  describe('getTenantModules', () => {
    it('returns tenant modules when found', async () => {
      const tenantId = new UUID().attributes.value;
      const modules = [
        {
          id: new UUID(),
          name: 'Module 1',
          description: 'Test module',
          isActive: true,
        },
        {
          id: new UUID(),
          name: 'Module 2',
          description: null,
          isActive: false,
        },
      ];

      tenantRepo.getTenantModules.mockResolvedValue(modules);

      const result = await service.getTenantModules(tenantId);

      expect(result).toEqual(modules);
      expect(tenantRepo.getTenantModules).toHaveBeenCalledWith(new UUID(tenantId));
    });

    it('returns empty array when no modules found', async () => {
      const tenantId = new UUID().attributes.value;

      tenantRepo.getTenantModules.mockResolvedValue([]);

      const result = await service.getTenantModules(tenantId);

      expect(result).toEqual([]);
      expect(tenantRepo.getTenantModules).toHaveBeenCalledWith(new UUID(tenantId));
    });

    it('handles invalid UUID gracefully', async () => {
      const invalidId = 'invalid-uuid';

      await expect(service.getTenantModules(invalidId)).rejects.toThrow();
    });
  });

  describe('updateTenant', () => {
    const updatedBy = new UUID().attributes.value;

    it('updates tenant name successfully', async () => {
      const tenant = createMockTenant({ name: 'Old Name' });
      const updatedTenant = createMockTenant({ name: 'New Name' });
      const updatePayload: UpdateTenantPayload = {
        name: 'New Name',
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.getById).toHaveBeenCalledWith(tenant.id);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('updates contact details successfully', async () => {
      const tenant = createMockTenant();
      const updatedTenant = createMockTenant({
        contactEmail: 'new@example.com',
        contactNumber: '+9876543210',
        address: 'New Address',
      });
      const updatePayload: UpdateTenantPayload = {
        contactEmail: 'new@example.com',
        contactNumber: '+9876543210',
        address: 'New Address',
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('updates contact details with null values', async () => {
      const tenant = createMockTenant();
      const updatedTenant = createMockTenant({
        contactNumber: null,
        address: null,
      });
      const updatePayload: UpdateTenantPayload = {
        contactNumber: null,
        address: null,
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('activates tenant when isActive is true', async () => {
      const tenant = createMockTenant({ isActive: false });
      const updatedTenant = createMockTenant({ isActive: true });
      const updatePayload: UpdateTenantPayload = {
        isActive: true,
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('deactivates tenant when isActive is false', async () => {
      const tenant = createMockTenant({ isActive: true });
      const updatedTenant = createMockTenant({ isActive: false });
      const updatePayload: UpdateTenantPayload = {
        isActive: false,
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('updates multiple fields at once', async () => {
      const tenant = createMockTenant();
      const updatedTenant = createMockTenant({
        name: 'Updated Name',
        contactEmail: 'updated@example.com',
        isActive: false,
      });
      const updatePayload: UpdateTenantPayload = {
        name: 'Updated Name',
        contactEmail: 'updated@example.com',
        isActive: false,
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(updatedTenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(updatedTenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('throws NotFoundError when tenant does not exist', async () => {
      const tenantId = new UUID().attributes.value;
      const updatePayload: UpdateTenantPayload = {
        name: 'New Name',
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(null);

      await expect(service.updateTenant(tenantId, updatePayload)).rejects.toThrow(NotFoundError);
      await expect(service.updateTenant(tenantId, updatePayload)).rejects.toThrow(
        `Tenant with ID ${tenantId} not found`,
      );
    });

    it('handles empty update payload gracefully', async () => {
      const tenant = createMockTenant();
      const updatePayload: UpdateTenantPayload = {
        updatedBy,
      };

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(tenant);

      const result = await service.updateTenant(tenant.id.attributes.value, updatePayload);

      expect(result).toBe(tenant);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });
  });

  describe('setTenantStatus', () => {
    it('throws NotFoundError when tenant does not exist', async () => {
      const tenantId = new UUID().attributes.value;
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(null);

      await expect(service.setTenantStatus(tenantId, true, actorId)).rejects.toThrow(NotFoundError);
      await expect(service.setTenantStatus(tenantId, true, actorId)).rejects.toThrow(
        `Tenant with ID ${tenantId} not found`,
      );
    });

    it('handles activate operation correctly', async () => {
      const tenant = createMockTenant({ isActive: false });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(tenant);

      await service.setTenantStatus(tenant.id.attributes.value, true, actorId);

      expect(tenantRepo.getById).toHaveBeenCalledWith(tenant.id);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });

    it('handles deactivate operation correctly', async () => {
      const tenant = createMockTenant({ isActive: true });
      const actorId = new UUID().attributes.value;

      tenantRepo.getById.mockResolvedValue(tenant);
      tenantRepo.save.mockResolvedValue(tenant);

      await service.setTenantStatus(tenant.id.attributes.value, false, actorId);

      expect(tenantRepo.getById).toHaveBeenCalledWith(tenant.id);
      expect(tenantRepo.save).toHaveBeenCalledWith(tenant);
    });
  });

  describe('searchTenantsWithModules', () => {
    it('searches tenants with basic query', async () => {
      const query: TenantListQuery = {
        pagination: { page: 1, limit: 10 },
      };

      const mockResponse = {
        tenants: [],
        pagination: { page: 1, limit: 10, total: 0 },
      };

      tenantRepo.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const result = await service.searchTenantsWithModules(query);

      expect(result).toEqual(mockResponse);
      expect(tenantRepo.searchTenantsWithModules).toHaveBeenCalledWith({
        pagination: { page: 1, limit: 10 },
      });
    });

    it('searches tenants with filters and sorting', async () => {
      const query: TenantListQuery = {
        filters: {
          isActive: true,
          search: 'test',
        },
        sort: {
          field: 'tenantName' as any,
          direction: 'asc',
        },
        pagination: { page: 1, limit: 10 },
      };

      const mockResponse = {
        tenants: [],
        pagination: { page: 1, limit: 10, total: 0 },
      };

      tenantRepo.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const result = await service.searchTenantsWithModules(query);

      expect(result).toEqual(mockResponse);
      expect(tenantRepo.searchTenantsWithModules).toHaveBeenCalledWith({
        filters: {
          isActive: true,
          search: 'test',
        },
        sort: {
          field: 'tenantName',
          direction: 'asc',
        },
        pagination: { page: 1, limit: 10 },
      });
    });

    it('handles empty search string in filters', async () => {
      const query: TenantListQuery = {
        filters: {
          search: '',
        },
        pagination: { page: 1, limit: 10 },
      };

      const mockResponse = {
        tenants: [],
        pagination: { page: 1, limit: 10, total: 0 },
      };

      tenantRepo.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const result = await service.searchTenantsWithModules(query);

      expect(result).toEqual(mockResponse);
      expect(tenantRepo.searchTenantsWithModules).toHaveBeenCalledWith({
        filters: {},
        pagination: { page: 1, limit: 10 },
      });
    });

    it('handles whitespace-only search string in filters', async () => {
      const query: TenantListQuery = {
        filters: {
          search: '   ',
        },
        pagination: { page: 1, limit: 10 },
      };

      const mockResponse = {
        tenants: [],
        pagination: { page: 1, limit: 10, total: 0 },
      };

      tenantRepo.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const result = await service.searchTenantsWithModules(query);

      expect(result).toEqual(mockResponse);
      expect(tenantRepo.searchTenantsWithModules).toHaveBeenCalledWith({
        filters: {},
        pagination: { page: 1, limit: 10 },
      });
    });

    it('handles filters with only pagination', async () => {
      const query: TenantListQuery = {
        filters: {},
        pagination: { page: 1, limit: 10 },
      };

      const mockResponse = {
        tenants: [],
        pagination: { page: 1, limit: 10, total: 0 },
      };

      tenantRepo.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const result = await service.searchTenantsWithModules(query);

      expect(result).toEqual(mockResponse);
      expect(tenantRepo.searchTenantsWithModules).toHaveBeenCalledWith({
        filters: {},
        pagination: { page: 1, limit: 10 },
      });
    });

    it('throws validation error for invalid pagination', async () => {
      const query: TenantListQuery = {
        pagination: { page: 0, limit: -1 },
      };

      await expect(service.searchTenantsWithModules(query)).rejects.toThrow();
    });
  });

  describe('createTenant - error scenarios', () => {
    const basePayload: TenantPayload = {
      name: 'New Tenant',
      contactEmail: 'admin@newtenant.com',
      modules: [],
      initialAdmin: {
        email: 'admin@newtenant.com',
        temporaryPassword: 'tempPass123',
        username: 'admin',
        firstName: 'Admin',
        lastName: 'User',
        phoneNumber: '+1234567890',
      },
      createdBy: new UUID().attributes.value,
      updatedBy: new UUID().attributes.value,
    };

    it('throws UniqueConstraintViolationError when tenant name already exists', async () => {
      const existingTenant = createMockTenant({ name: 'New Tenant' });

      tenantRepo.getByName.mockResolvedValue(existingTenant);

      await expect(service.createTenant(basePayload)).rejects.toThrow(UniqueConstraintViolationError);
      await expect(service.createTenant(basePayload)).rejects.toThrow('Tenant name already exists');
    });

    it('throws UniqueConstraintViolationError when admin email already exists', async () => {
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(),
          firstName: 'Existing',
          middleName: null,
          lastName: 'User',
          email: 'admin@newtenant.com',
          username: 'existinguser',
          phoneNumber: '+1234567890',
          isActive: true,
          emailVerified: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createTenant(basePayload)).rejects.toThrow(UniqueConstraintViolationError);
      await expect(service.createTenant(basePayload)).rejects.toThrow('Agency admin with this email already exists');
    });

    it('throws UniqueConstraintViolationError when username already exists', async () => {
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(),
          firstName: 'Existing',
          middleName: null,
          lastName: 'User',
          email: 'different@email.com',
          username: 'admin',
          phoneNumber: '+1234567890',
          isActive: true,
          emailVerified: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(existingUser);

      await expect(service.createTenant(basePayload)).rejects.toThrow(UniqueConstraintViolationError);
      await expect(service.createTenant(basePayload)).rejects.toThrow('Username already exists');
    });

    it('handles external auth user creation failure', async () => {
      const tenant = createMockTenant();

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockRejectedValue(new Error('External auth service failed'));

      await expect(service.createTenant(basePayload)).rejects.toThrow('External auth service failed');
    });

    it('throws error when no modules are assigned to tenant', async () => {
      const tenant = createMockTenant();

      const payloadWithoutModules = { ...basePayload, modules: [] };

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: new UUID(),
        email: basePayload.initialAdmin.email,
      } as any);
      tenantRepo.getTenantModules.mockResolvedValue([]);

      await expect(service.createTenant(payloadWithoutModules)).rejects.toThrow('No modules assigned to tenant');
      expect(tenantRepo.enableModuleForTenant).not.toHaveBeenCalled();
    });

    it('creates tenant without phone number when not provided', async () => {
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
          phoneNumber: undefined,
          isActive: true,
          emailVerified: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );

      const moduleId = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const mockAdminRoles = [
        Role.create(
          {
            name: 'User Admin',
            description: 'User administration role',
            moduleId: moduleId,
            isActive: true,
          },
          createdBy,
          updatedBy,
        ),
      ];

      const payloadWithoutPhone: TenantPayload = {
        ...basePayload,
        modules: [new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          // phoneNumber is omitted
        },
      };

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.getTenantModules.mockResolvedValue([
        {
          id: new UUID(payloadWithoutPhone.modules[0]!),
          name: 'M1',
          description: null,
          isActive: true,
        },
      ]);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: mockUser.attributes.authId,
        email: mockUser.attributes.email,
      } as any);
      roleRepo.getRolesByModules.mockResolvedValue(mockAdminRoles);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createTenant(payloadWithoutPhone);

      expect(result).toBeDefined();
      expect(userRepo.save).toHaveBeenCalledTimes(1);
      const savedUser: User = userRepo.save.mock.calls[0][0];
      // When phoneNumber is not provided in payload, it should be null in the created user
      expect(savedUser.attributes.phoneNumber).toBeUndefined();
    });

    it('creates tenant with optional contact details', async () => {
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
          phoneNumber: '+1234567890',
          isActive: true,
          emailVerified: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );

      const moduleId = new UUID();
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const mockAdminRoles = [
        Role.create(
          {
            name: 'User Admin',
            description: 'User administration role',
            moduleId: moduleId,
            isActive: true,
          },
          createdBy,
          updatedBy,
        ),
      ];

      const payloadWithOptionalDetails = {
        ...basePayload,
        modules: [new UUID().attributes.value],
        contactNumber: '+9876543210',
        address: '456 Optional St',
      };

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.getTenantModules.mockResolvedValue([
        {
          id: new UUID(payloadWithOptionalDetails.modules[0]!),
          name: 'M1',
          description: null,
          isActive: true,
        },
      ]);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: mockUser.attributes.authId,
        email: mockUser.attributes.email,
      } as any);
      roleRepo.getRolesByModules.mockResolvedValue(mockAdminRoles);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createTenant(payloadWithOptionalDetails);

      expect(result).toBeDefined();
    });

    it('handles external tenant creation failure', async () => {
      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockRejectedValue(new Error('External tenant creation failed'));

      await expect(service.createTenant(basePayload)).rejects.toThrow('External tenant creation failed');
      expect(tenantRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('transformToDTO', () => {
    it('transforms tenant with modules to DTO correctly', () => {
      const input = {
        id: new UUID(),
        name: 'Test Tenant',
        modules: [
          {
            id: new UUID(),
            name: 'Module 1',
            description: 'Test module description',
            isActive: true,
          },
          {
            id: new UUID(),
            name: 'Module 2',
            description: null,
            isActive: false,
          },
        ],
      };

      const result = transformToDTO(input);

      expect(result).toEqual({
        id: input.id.attributes.value,
        name: input.name,
        modules: [
          {
            id: input.modules[0].id.attributes.value,
            name: 'Module 1',
            description: 'Test module description',
            isActive: true,
          },
          {
            id: input.modules[1].id.attributes.value,
            name: 'Module 2',
            description: null,
            isActive: false,
          },
        ],
      });
    });

    it('handles tenant with no modules', () => {
      const input = {
        id: new UUID(),
        name: 'Empty Tenant',
        modules: [],
      };

      const result = transformToDTO(input);

      expect(result).toEqual({
        id: input.id.attributes.value,
        name: input.name,
        modules: [],
      });
    });

    it('handles module with null name and isActive', () => {
      const input = {
        id: new UUID(),
        name: 'Test Tenant',
        modules: [
          {
            id: new UUID(),
            name: null as any,
            description: 'Has null name',
            isActive: null as any,
          },
        ],
      };

      const result = transformToDTO(input);

      expect(result).toEqual({
        id: input.id.attributes.value,
        name: input.name,
        modules: [
          {
            id: input.modules[0].id.attributes.value,
            name: '',
            description: 'Has null name',
            isActive: false,
          },
        ],
      });
    });

    it('handles module with undefined name and isActive', () => {
      const input = {
        id: new UUID(),
        name: 'Test Tenant',
        modules: [
          {
            id: new UUID(),
            name: undefined as any,
            description: 'Has undefined name',
            isActive: undefined as any,
          },
        ],
      };

      const result = transformToDTO(input);

      expect(result).toEqual({
        id: input.id.attributes.value,
        name: input.name,
        modules: [
          {
            id: input.modules[0].id.attributes.value,
            name: '',
            description: 'Has undefined name',
            isActive: false,
          },
        ],
      });
    });
  });

  describe('edge cases and repository errors', () => {
    it('handles repository errors in getTenantModules', async () => {
      const tenantId = new UUID().attributes.value;
      const error = new Error('Repository connection failed');

      tenantRepo.getTenantModules.mockRejectedValue(error);

      await expect(service.getTenantModules(tenantId)).rejects.toThrow(error);
    });

    it('handles repository errors in updateTenant', async () => {
      const tenantId = new UUID().attributes.value;
      const updatePayload: UpdateTenantPayload = {
        name: 'New Name',
        updatedBy: new UUID().attributes.value,
      };
      const error = new Error('Repository save failed');

      tenantRepo.getById.mockRejectedValue(error);

      await expect(service.updateTenant(tenantId, updatePayload)).rejects.toThrow(error);
    });

    it('handles repository errors in setTenantStatus', async () => {
      const tenantId = new UUID().attributes.value;
      const actorId = new UUID().attributes.value;
      const error = new Error('Repository get failed');

      tenantRepo.getById.mockRejectedValue(error);

      await expect(service.setTenantStatus(tenantId, true, actorId)).rejects.toThrow(error);
    });

    it('handles repository errors in setTenantModuleStatus', async () => {
      const tenantId = new UUID().attributes.value;
      const moduleId = new UUID().attributes.value;
      const error = new Error('Repository module status update failed');

      tenantRepo.setTenantModuleStatus.mockRejectedValue(error);

      const testPrincipal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(),
      } as Principal;

      await expect(
        service.setTenantModuleStatus(
          {
            tenant_id: new UUID(tenantId),
            module_id: new UUID(moduleId),
            status: true,
            actorId: new UUID(),
          },
          testPrincipal,
        ),
      ).rejects.toThrow(error);
    });

    it('handles repository errors in searchTenantsWithModules', async () => {
      const query: TenantListQuery = {
        pagination: { page: 1, limit: 10 },
      };
      const error = new Error('Search repository failed');

      tenantRepo.searchTenantsWithModules.mockRejectedValue(error);

      await expect(service.searchTenantsWithModules(query)).rejects.toThrow(error);
    });

    it('handles createTenant with module enabling failure', async () => {
      const tenant = createMockTenant();

      const payload: TenantPayload = {
        name: 'New Tenant',
        contactEmail: 'admin@newtenant.com',
        modules: [new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@newtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      tenantRepo.getByName.mockResolvedValue(null);
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      externalAuthRepo.createExternalTenant.mockResolvedValue({
        tenantId: new UUID(),
        tenantName: 'New Tenant',
      } as any);
      tenantRepo.save.mockResolvedValue(tenant);
      tenantRepo.enableModuleForTenant.mockRejectedValue(new Error('Module enabling failed'));

      await expect(service.createTenant(payload)).rejects.toThrow('Module enabling failed');
    });
  });
});
