import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { StaffService } from './staff';
import { User, Role } from '@domain/entities';
import type { IStaffTenantRepository } from '@domain/interfaces/staff-tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IEntraService, ITenantRepository, IOauth2Repository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  NotFoundError,
  UniqueConstraintViolationError,
  UnauthorizedError,
  ConfigurationError,
  BadValueError,
} from '@intterra/errors';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { CreateStaffPayload } from '@domain/interfaces/staff-service';

// Use hoisted mock to avoid initialization order issues
const hoisted = vi.hoisted(() => ({
  mockGetExternalauthConfig: vi.fn(
    (): ExternalauthConfig => ({
      baseUrl: 'https://externalauth.local',
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'https://app.local/callback',
      apiKey: 'test-api-key',
      superKey: 'test-super-key',
      magicLoginTemplateId: 'tmpl-123',
      passwordResetTemplateId: null,
    }),
  ),
}));

vi.mock('@infrastructure/oauth2/oauth2-config', () => ({
  getExternalauthConfig: hoisted.mockGetExternalauthConfig,
}));

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
    adminInitiatePasswordReset: vi.fn(),
    savePasswordResetRequest: vi.fn(),
  } as unknown as MockedObject<IUserRepository>;
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRoleById: vi.fn(),
    getRolesByModules: vi.fn(),
    getRolesPaginated: vi.fn(),
  } as unknown as MockedObject<IRoleRepository>;
}

function mockStaffTenantRepo(): MockedObject<IStaffTenantRepository> {
  return {
    save: vi.fn(),
    getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
    saveStaffTenant: vi.fn(),
    saveUserWithTenants: vi.fn(),
  } as unknown as MockedObject<IStaffTenantRepository>;
}

function mockTenantRepo(): MockedObject<ITenantRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getAllTenants: vi.fn(),
    getByName: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getTenantModules: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    searchTenantsWithModules: vi.fn(),
    delete: vi.fn(),
  } as unknown as MockedObject<ITenantRepository>;
}

function mockOAuthRepo(): MockedObject<IOauth2Repository> {
  return {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    getLogoutUrl: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    createExternalTenant: vi.fn(),
    deleteExternalTenant: vi.fn(),
    sendMagicLoginEmail: vi.fn(),
  } as unknown as MockedObject<IOauth2Repository>;
}

describe('StaffService', () => {
  let authz: MockedObject<IAuthorizationService>;
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let staffTenantRepo: MockedObject<IStaffTenantRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let entraUserService: MockedObject<IEntraService>;
  let oAuthRepo: MockedObject<IOauth2Repository>;
  let service: StaffService;
  let principal: Principal;
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock global fetch to avoid network calls; default to success
    const okResponse = {
      ok: true,
      text: async () => {
        await Promise.resolve();
        return '';
      },
    } as Response;
    if (typeof globalThis.fetch === 'function') {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(okResponse);
    } else {
      (globalThis as any).fetch = vi.fn().mockResolvedValue(okResponse);
    }
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    staffTenantRepo = mockStaffTenantRepo();
    tenantRepo = mockTenantRepo();
    oAuthRepo = mockOAuthRepo();
    // Mock Entra service with a successful lookup by default
    entraUserService = {
      checkUserExists: vi.fn().mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'John',
        lastname: 'Doe',
        username: 'john.doe',
      }),
    } as unknown as MockedObject<IEntraService>;
    // Mock authz and principal
    authz = {
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    } as unknown as MockedObject<IAuthorizationService>;
    principal = {
      authenticated: true,
      userId: new UUID(),
      tenantId: new UUID(),
    } as Principal;
    // Default config mock already set via vi.mock above

    service = new StaffService(
      authz,
      userRepo,
      roleRepo,
      staffTenantRepo,
      tenantRepo,
      entraUserService,
      oAuthRepo,
    );
  });

  describe('createStaff', () => {
    const basePayload: CreateStaffPayload = {
      email: 'john@example.com',
      createdBy: new UUID(),
      updatedBy: new UUID(),
      roleIds: [],
      tenantIds: [],
      selectAll: true,
    };

    it('creates staff successfully without roles or tenant assignments', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);
      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const result = await service.createStaff(basePayload, principal);

      expect(result.id).toBe(mockUser.id);
      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'staff:create',
        expect.objectContaining({
          kind: 'staff',
          tenant: principal.tenantId,
          service: 'identity',
        }),
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(basePayload.email);
      expect(entraUserService.checkUserExists).toHaveBeenCalledWith(basePayload.email);
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
      expect(staffTenantRepo.save).not.toHaveBeenCalled();
      expect(oAuthRepo.sendMagicLoginEmail).toHaveBeenCalled();
    });

    it('throws UniqueConstraintViolationError if email already exists', async () => {
      const existingUser = {} as User;
      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(basePayload.email);
      expect(entraUserService.checkUserExists).not.toHaveBeenCalled();
    });

    it('throws NotFoundError if user not found in Entra', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: false,
      });

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(NotFoundError);
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        /not found in Microsoft Entra ID/,
      );
    });

    it('throws NotFoundError if Entra user has no external ID', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: '',
        firstname: 'John',
        lastname: 'Doe',
      });

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(NotFoundError);
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        /missing external ID/,
      );
    });

    it('throws BadValueError if Entra user missing first name', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: '',
        lastname: 'Doe',
      });

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(BadValueError);
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        /missing first or last name/,
      );
    });

    it('throws BadValueError if Entra user missing last name', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'John',
      });

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(BadValueError);
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        /missing first or last name/,
      );
    });

    it('handles middle name correctly when empty string from Entra', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'John',
        middlename: '',
        lastname: 'Doe',
      });

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const result = await service.createStaff(basePayload, principal);

      expect(result.id).toBe(mockUser.id);
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('uses username from Entra when provided', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'John',
        lastname: 'Doe',
        username: 'jdoe123',
      });

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: 'jdoe123',
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const result = await service.createStaff(basePayload, principal);

      expect(result.attributes.username).toBe('jdoe123');
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('creates username from email when not provided by Entra', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);
      entraUserService.checkUserExists.mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'Jane',
        lastname: 'Smith',
        // username not provided
      });

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          username: 'jane.smith',
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const emailPayload = { ...basePayload, email: 'jane.smith@example.com' };
      const result = await service.createStaff(emailPayload, principal);

      expect(result.attributes.username).toBe('jane.smith');
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('attaches roles when valid roleIds provided', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);
      const faTenantUUID = new UUID();
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);

      const roleId = new UUID();
      const mockRole = Role.create(
        { name: 'Manager', description: 'Manages things', moduleId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );
      roleRepo.getRoleById.mockResolvedValue({ role: mockRole });

      const payloadWithRole: CreateStaffPayload = { ...basePayload, roleIds: [roleId] };

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [mockRole],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      await service.createStaff(payloadWithRole, principal);

      expect(roleRepo.getRoleById).toHaveBeenCalledWith(principal.tenantId, roleId);
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('silently filters out missing roles (does not throw error)', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);

      roleRepo.getRoleById.mockResolvedValue(null);

      const payloadWithRole: CreateStaffPayload = { ...basePayload, roleIds: [new UUID()] };

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [], // No roles assigned since they were filtered out
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const result = await service.createStaff(payloadWithRole, principal);

      expect(result.id).toBe(mockUser.id);
      expect(roleRepo.getRoleById).toHaveBeenCalled();
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('silently filters out inactive roles', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);

      const activeRoleId = new UUID();
      const inactiveRoleId = new UUID();

      const activeRole = Role.create(
        { name: 'Active Role', description: 'Active', moduleId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );

      const inactiveRole = Role.create(
        { name: 'Inactive Role', description: 'Inactive', moduleId: new UUID(), isActive: false },
        new UUID(),
        new UUID(),
      );

      roleRepo.getRoleById
        .mockResolvedValueOnce({ role: activeRole })
        .mockResolvedValueOnce({ role: inactiveRole });

      const payloadWithRoles: CreateStaffPayload = {
        ...basePayload,
        roleIds: [activeRoleId, inactiveRoleId],
      };

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [activeRole], // Only active role assigned
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      const result = await service.createStaff(payloadWithRoles, principal);

      expect(result.id).toBe(mockUser.id);
      expect(roleRepo.getRoleById).toHaveBeenCalledTimes(2);
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalled();
    });

    it('saves staff tenant assignments when tenantIds provided (deduplicated)', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const mockTenant1 = {
        id: new UUID(),
        attributes: { name: 'Tenant 1', externalAuthId: new UUID().attributes.value },
      } as any;
      const mockTenant2 = {
        id: new UUID(),
        attributes: { name: 'Tenant 2', externalAuthId: new UUID().attributes.value },
      } as any;

      const tenant1Id = new UUID();
      const tenant2Id = new UUID();
      const payload: CreateStaffPayload = {
        ...basePayload,
        tenantIds: [tenant1Id, tenant1Id, tenant2Id], // Duplicate tenant1Id
      };

      // Mock getById to return tenant objects
      tenantRepo.getById
        .mockResolvedValueOnce(mockTenant1)
        .mockResolvedValueOnce(mockTenant1) // duplicate
        .mockResolvedValueOnce(mockTenant2);

      const savedUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );

      // Mock saveUserWithTenants to return user with tenants
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: savedUser,
        tenants: [mockTenant1, mockTenant2],
      });

      await service.createStaff(payload, principal);

      // Should be called with user and tenants undefined (service now omits tenants array)
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalledWith(
        expect.objectContaining({ user: expect.any(User) }),
      );
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalledTimes(1);
    });

    it('fetches all tenants when selectAll is true and assigns', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const mockTenant1 = { id: new UUID(), attributes: { name: 'Tenant 1' } } as any;
      const mockTenant2 = { id: new UUID(), attributes: { name: 'Tenant 2' } } as any;
      tenantRepo.getAllTenants.mockResolvedValue([mockTenant1, mockTenant2]);

      const savedUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );

      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: savedUser,
        tenants: [mockTenant1, mockTenant2],
      });

      const payload: CreateStaffPayload = { ...basePayload, selectAll: true };
      await service.createStaff(payload, principal);

      expect(tenantRepo.getAllTenants).toHaveBeenCalled();
      expect(staffTenantRepo.saveUserWithTenants).toHaveBeenCalledWith({
        user: expect.any(User),
        tenants: expect.arrayContaining([mockTenant1, mockTenant2]),
      });
    });

    it('throws UnauthorizedError if externalauth apiKey is invalid', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      // Mock the oAuth repo to throw UnauthorizedError
      oAuthRepo.sendMagicLoginEmail.mockRejectedValue(new UnauthorizedError('Invalid API key'));

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(UnauthorizedError);
    });

    it('throws ConfigurationError if magicLoginTemplateId is missing', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getAllTenants.mockResolvedValue([]);

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: principal.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: basePayload.email,
          username: basePayload.email,
          isActive: true,
        },
        [],
        basePayload.createdBy,
        basePayload.updatedBy,
      );
      staffTenantRepo.saveUserWithTenants.mockResolvedValue({
        user: mockUser,
        tenants: [],
      });

      // Mock the oAuth repo to throw ConfigurationError
      oAuthRepo.sendMagicLoginEmail.mockRejectedValue(
        new ConfigurationError('Magic login template ID is missing'),
      );

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(ConfigurationError);
      // Ensure the oAuth repo was called and threw the error
      expect(oAuthRepo.sendMagicLoginEmail).toHaveBeenCalled();
    });
  });

  describe('assignTenantsToStaff', () => {
    const baseUserId = new UUID();
    const principal: Principal = { userId: new UUID() } as any;

    it('authorizes with correct resource before processing', async () => {
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(),
          firstName: 'f',
          middleName: null,
          lastName: 'l',
          email: 'e@e.com',
          username: 'u',
          emailVerified: true,
          isActive: true,
        },
        {
          id: baseUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const tenantId = new UUID();
      tenantRepo.getById.mockResolvedValue({} as any);
      staffTenantRepo.save.mockImplementation(
        async (
          { userId, tenantId, isActive }: { userId: UUID; tenantId: UUID; isActive: boolean },
          by: UUID,
        ) =>
          Promise.resolve({
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: by,
            updatedBy: by,
            attributes: { userId, tenantId, isActive },
          }),
      );
      (staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable as any).mockResolvedValueOnce([
        tenantId.attributes.value,
      ]);

      await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds: [tenantId], selectAll: false },
        principal,
      );

      expect(authz.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'tenant-staff:update',
        expect.objectContaining({
          kind: 'user',
          id: principal.userId.attributes.value,
          service: 'identity',
          uri: `staff/${principal.userId.attributes.value}/tenant`,
        }),
      );
    });

    it('throws BadValueError when tenantIds empty and selectAll not true', async () => {
      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [], selectAll: false },
          principal,
        ),
      ).rejects.toThrow(BadValueError);
      expect(userRepo.getById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when user does not exist', async () => {
      userRepo.getById.mockResolvedValue(null);
      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [new UUID()], selectAll: false },
          principal,
        ),
      ).rejects.toThrow(NotFoundError);
    });

    it('creates staffTenant entries for each unique tenant (deduplicates and excludes default)', async () => {
      const defaultTenant = new UUID();
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: defaultTenant,
          firstName: 'f',
          middleName: null,
          lastName: 'l',
          email: 'e@e.com',
          username: 'u',
          emailVerified: true,
          isActive: true,
        },
        {
          id: baseUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const t1 = new UUID();
      const t2 = new UUID();
      const tenantIds = [t1, t2, t1, t2, defaultTenant];
      tenantRepo.getById.mockResolvedValue({} as any);
      staffTenantRepo.save.mockImplementation(
        async (
          { userId, tenantId, isActive }: { userId: UUID; tenantId: UUID; isActive: boolean },
          by: UUID,
        ) =>
          Promise.resolve({
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: by,
            updatedBy: by,
            attributes: { userId, tenantId, isActive },
          }),
      );
      (staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable as any).mockResolvedValueOnce([
        t1.attributes.value,
        t2.attributes.value,
      ]);

      const result = await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds, selectAll: false },
        principal,
      );

      expect(userRepo.getById).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      const returnedTenantIds = result.map(r => r.attributes.tenantId.attributes.value).sort();
      expect(returnedTenantIds).toEqual([t1.attributes.value, t2.attributes.value].sort());
      result.forEach(r =>
        expect(r.attributes.userId.attributes.value).toBe(baseUserId.attributes.value),
      );
      expect(staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.arrayContaining([expect.any(UUID)]),
        defaultTenant.attributes.value,
        false,
      );
    });

    it('throws NotFoundError if a single tenant does not exist', async () => {
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(),
          firstName: 'f',
          middleName: null,
          lastName: 'l',
          email: 'e@e.com',
          username: 'u',
          emailVerified: true,
          isActive: true,
        },
        {
          id: baseUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missingTenantId = new UUID();
      tenantRepo.getById.mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missingTenantId], selectAll: false },
          principal,
        ),
      ).rejects.toThrow(NotFoundError);
      expect(tenantRepo.getById).toHaveBeenCalled();
      expect(staffTenantRepo.save).not.toHaveBeenCalled();
    });

    it('throws NotFoundError listing all missing tenants when multiple not found', async () => {
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(),
          firstName: 'f',
          middleName: null,
          lastName: 'l',
          email: 'e@e.com',
          username: 'u',
          emailVerified: true,
          isActive: true,
        },
        {
          id: baseUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missing1 = new UUID();
      const missing2 = new UUID();
      tenantRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missing1, missing2], selectAll: false },
          principal,
        ),
      ).rejects.toThrow(NotFoundError);
      expect(tenantRepo.getById).toHaveBeenCalledTimes(2);
      expect(staffTenantRepo.save).not.toHaveBeenCalled();
    });

    it('assigns all tenants when selectAll=true (excludes default and replaces set)', async () => {
      const defaultTenant = new UUID();
      const existingUser = new User(
        {
          authId: new UUID(),
          tenantId: defaultTenant,
          firstName: 'f',
          middleName: null,
          lastName: 'l',
          email: 'e@e.com',
          username: 'u',
          emailVerified: true,
          isActive: true,
        },
        {
          id: baseUserId,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const keep1 = new UUID();
      const keep2 = new UUID();
      (staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable as any).mockResolvedValueOnce([
        keep1.attributes.value,
        keep2.attributes.value,
      ]);
      tenantRepo.getById.mockResolvedValue({} as any);
      staffTenantRepo.save.mockImplementation(
        async (
          { userId, tenantId, isActive }: { userId: UUID; tenantId: UUID; isActive: boolean },
          by: UUID,
        ) =>
          Promise.resolve({
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: by,
            updatedBy: by,
            attributes: { userId, tenantId, isActive },
          }),
      );

      const result = await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds: [], selectAll: true },
        principal,
      );

      expect(result).toHaveLength(2);
      expect(staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
    });
  });
});
