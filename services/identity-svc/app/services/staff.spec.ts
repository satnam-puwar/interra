import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { StaffService } from './staff';
import { User, Role } from '@domain/entities';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IStaffRepository, CreateStaffPayload } from '@domain/interfaces/staff-repo';
import type { ITenantService } from '@domain/interfaces/tenant-service';
import type { IEntraService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  NotFoundError,
  UniqueConstraintViolationError,
  UnauthorizedError,
  ConfigurationError,
} from '@intterra/errors';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';

// Use hoisted mock to avoid initialization order issues
const hoisted = vi.hoisted(() => ({
  mockGetExternalauthConfig: vi.fn(
    (): ExternalauthConfig => ({
      baseUrl: 'https://externalauth.local',
      clientId: 'client-id',
      clientSecret: 'client-secret',
      redirectUri: 'https://app.local/callback',
      apiKey: 'test-api-key',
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
  } as unknown as MockedObject<IUserRepository>;
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRoleById: vi.fn(),
    getRolesPaginated: vi.fn(),
    getRolesByModules: vi.fn(),
  } as unknown as MockedObject<IRoleRepository>;
}

function mockStaffRepo(): MockedObject<IStaffRepository> {
  return {
    saveStaffTenant: vi.fn(),
  } as unknown as MockedObject<IStaffRepository>;
}

function mockTenantService(): MockedObject<ITenantService> {
  return {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    setTenantPublicStatus: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn(),
  } as unknown as MockedObject<ITenantService>;
}

describe('StaffService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let staffRepo: MockedObject<IStaffRepository>;
  let tenantService: MockedObject<ITenantService>;
  let service: StaffService;
  let entraUserService: MockedObject<IEntraService>;
  let authz: MockedObject<IAuthorizationService>;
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
    staffRepo = mockStaffRepo();
    tenantService = mockTenantService();
    // Mock Entra service with a successful lookup by default
    entraUserService = {
      checkUserExists: vi.fn().mockResolvedValue({
        exists: true,
        id: new UUID().attributes.value,
        firstname: 'John',
        middlename: null,
        lastname: 'Doe',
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
      userRepo,
      roleRepo,
      staffRepo,
      tenantService,
      entraUserService,
      authz,
    );
  });

  describe('createStaff', () => {
    const basePayload: CreateStaffPayload = {
      email: 'john@example.com',
      tenantId: new UUID(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
      roleIds: [],
      tenantIds: [],
    };

    it('creates staff successfully without roles or tenant assignments', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: basePayload.tenantId,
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
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createStaff(basePayload, principal);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(basePayload.email);
      expect(userRepo.save).toHaveBeenCalled();
      expect(staffRepo.saveStaffTenant).not.toHaveBeenCalled();
    });

    it('throws UniqueConstraintViolationError if email already exists', async () => {
      const existingUser = {} as User;
      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
    });

    it('attaches roles when valid roleIds provided', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const roleId = new UUID();
      const mockRole = Role.create(
        { name: 'Manager', description: 'Manages things', moduleId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );
      roleRepo.getById.mockResolvedValue(mockRole);

      const payloadWithRole: CreateStaffPayload = { ...basePayload, roleIds: [roleId] };

      const mockUser = User.create(
        {
          authId: new UUID(),
          tenantId: basePayload.tenantId,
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
      userRepo.save.mockResolvedValue(mockUser);

      await service.createStaff(payloadWithRole, principal);

      expect(roleRepo.getById).toHaveBeenCalledWith(roleId);
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('throws NotFoundError if any role not found', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      roleRepo.getById.mockResolvedValue(null);

      const payloadWithRole: CreateStaffPayload = { ...basePayload, roleIds: [new UUID()] };

      await expect(service.createStaff(payloadWithRole, principal)).rejects.toThrow(NotFoundError);
    });

    it('saves staff tenant assignments when tenantIds provided (deduplicated)', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const tenant1 = new UUID();
      const tenant2 = new UUID();
      const payload: CreateStaffPayload = {
        ...basePayload,
        tenantIds: [tenant1, tenant1, tenant2],
      };

      const savedUser = User.create(
        {
          authId: new UUID(),
          tenantId: basePayload.tenantId,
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
      userRepo.save.mockResolvedValue(savedUser);

      await service.createStaff(payload, principal);

      // Should be called for unique tenants only
      expect(staffRepo.saveStaffTenant).toHaveBeenCalledTimes(2);
      const { calls } = (staffRepo.saveStaffTenant as any).mock;
      const calledTenantIds = calls.map((c: any[]) => c[0].tenantId.attributes.value).sort();
      expect(calledTenantIds).toEqual([tenant1.attributes.value, tenant2.attributes.value].sort());
    });

    it("fetches all tenants when tenantIds is 'ALL' and assigns", async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const t1 = new UUID();
      const t2 = new UUID();
      tenantService.searchTenantsWithModules.mockResolvedValue({
        tenants: [
          {
            id: t1.attributes.value,
            name: 'T1',
            description: null,
            contactEmail: 'a@b.com',
            isActive: true,
            isPublic: false,
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date(),
            modules: [],
          },
          {
            id: t2.attributes.value,
            name: 'T2',
            description: null,
            contactEmail: 'c@d.com',
            isActive: true,
            isPublic: false,
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date(),
            modules: [],
          },
        ],
        pagination: { total: 2, page: 1, limit: 500 },
      });

      const savedUser = User.create(
        {
          authId: new UUID(),
          tenantId: basePayload.tenantId,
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
      userRepo.save.mockResolvedValue(savedUser);

      const payload: CreateStaffPayload = { ...basePayload, tenantIds: 'ALL' };
      await service.createStaff(payload, principal);

      expect(tenantService.searchTenantsWithModules).toHaveBeenCalled();
      expect(staffRepo.saveStaffTenant).toHaveBeenCalledTimes(2);
      const calledTenantIds = (staffRepo.saveStaffTenant as any).mock.calls
        .map((c: any[]) => c[0].tenantId.attributes.value)
        .sort();
      expect(calledTenantIds).toEqual([t1.attributes.value, t2.attributes.value].sort());
    });

    it('throws UnauthorizedError if externalauth apiKey is invalid', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      // Override config for this test case
      hoisted.mockGetExternalauthConfig.mockReturnValueOnce({
        baseUrl: 'x',
        clientId: 'x',
        clientSecret: 'x',
        redirectUri: 'x',
        apiKey: '   ', // invalid
        magicLoginTemplateId: 'tmpl-123',
        passwordResetTemplateId: null,
      } as ExternalauthConfig);
      // Re-create service so constructor reads the overridden config
      service = new StaffService(
        userRepo,
        roleRepo,
        staffRepo,
        tenantService,
        entraUserService,
        authz,
      );
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(UnauthorizedError);
    });

    it('throws ConfigurationError if magicLoginTemplateId is missing', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      hoisted.mockGetExternalauthConfig.mockReturnValueOnce({
        baseUrl: 'https://externalauth.local',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        redirectUri: 'https://app.local/callback',
        apiKey: 'valid-key',
        magicLoginTemplateId: '', // invalid
        passwordResetTemplateId: null,
      } as ExternalauthConfig);
      service = new StaffService(
        userRepo,
        roleRepo,
        staffRepo,
        tenantService,
        entraUserService,
        authz,
      );
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(ConfigurationError);
      // Ensure fetch was not called
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  });
});
