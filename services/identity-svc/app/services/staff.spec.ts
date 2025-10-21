import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { StaffService } from './staff';
import { User, Role } from '@domain/entities';
import type { IStaffTenantRepository } from '@domain/interfaces/staff-tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IEntraService, ITenantRepository } from '@domain/interfaces';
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

function mockStaffTenantRepo(): MockedObject<IStaffTenantRepository> {
  return {
    save: vi.fn(),
    getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
    saveStaffTenant: vi.fn(),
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

describe('StaffService', () => {
  let authz: MockedObject<IAuthorizationService>;
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let staffTenantRepo: MockedObject<IStaffTenantRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let entraUserService: MockedObject<IEntraService>;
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
      authz,
      userRepo,
      roleRepo,
      staffTenantRepo,
      tenantRepo,
      entraUserService,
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
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createStaff(basePayload, principal);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(basePayload.email);
      expect(userRepo.save).toHaveBeenCalled();
      expect(staffTenantRepo.save).not.toHaveBeenCalled();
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
      userRepo.save.mockResolvedValue(savedUser);

      await service.createStaff(payload, principal);

      // Should be called for unique tenants only
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
      const { calls } = (staffTenantRepo.save as any).mock;
      const calledTenantIds = calls.map((c: any[]) => c[0].tenantId.attributes.value).sort();
      expect(calledTenantIds).toEqual([tenant1.attributes.value, tenant2.attributes.value].sort());
    });

    it("fetches all tenants when tenantIds is 'ALL' and assigns", async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      const t1 = new UUID();
      const t2 = new UUID();
      tenantRepo.getAllTenants.mockResolvedValue([{ id: t1 } as any, { id: t2 } as any]);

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
      userRepo.save.mockResolvedValue(savedUser);

      const payload: CreateStaffPayload = { ...basePayload, tenantIds: 'ALL' };
      await service.createStaff(payload, principal);

      expect(tenantRepo.getAllTenants).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
      const calledTenantIds = (staffTenantRepo.save as any).mock.calls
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
        authz,
        userRepo,
        roleRepo,
        staffTenantRepo,
        tenantRepo,
        entraUserService,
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
        authz,
        userRepo,
        roleRepo,
        staffTenantRepo,
        tenantRepo,
        entraUserService,
      );
      await expect(service.createStaff(basePayload, principal)).rejects.toThrow(ConfigurationError);
      // Ensure fetch was not called
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  });

  describe('assignTenantsToStaff', () => {
    const baseUserId = new UUID().attributes.value;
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const tenantId = new UUID().attributes.value;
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
        tenantId,
      ]);

      await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds: [tenantId], selectAll: false } as any,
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
          { userId: baseUserId, tenantIds: [], selectAll: false } as any,
          principal,
        ),
      ).rejects.toThrow(BadValueError);
      expect(userRepo.getById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when user does not exist', async () => {
      userRepo.getById.mockResolvedValue(null);
      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [new UUID().attributes.value], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const t1 = new UUID().attributes.value;
      const t2 = new UUID().attributes.value;
      const tenantIds = [t1, t2, t1, t2, defaultTenant.attributes.value];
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
        t1,
        t2,
      ]);

      const result = await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds, selectAll: false } as any,
        principal,
      );

      expect(userRepo.getById).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      const returnedTenantIds = result.map(r => r.attributes.tenantId.attributes.value).sort();
      expect(returnedTenantIds).toEqual([t1, t2].sort());
      result.forEach(r => expect(r.attributes.userId.attributes.value).toBe(baseUserId));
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missingTenantId = new UUID().attributes.value;
      tenantRepo.getById.mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missingTenantId], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missing1 = new UUID().attributes.value;
      const missing2 = new UUID().attributes.value;
      tenantRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missing1, missing2], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const keep1 = new UUID().attributes.value;
      const keep2 = new UUID().attributes.value;
      (staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable as any).mockResolvedValueOnce([
        keep1,
        keep2,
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
        { userId: existingUser.id.attributes.value, tenantIds: [], selectAll: true } as any,
        principal,
      );

      expect(result).toHaveLength(2);
      expect(staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
    });
  });

  describe('assignTenantsToStaff', () => {
    const baseUserId = new UUID().attributes.value;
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const tenantId = new UUID().attributes.value;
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
        tenantId,
      ]);

      await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds: [tenantId], selectAll: false } as any,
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
          { userId: baseUserId, tenantIds: [], selectAll: false } as any,
          principal,
        ),
      ).rejects.toThrow(BadValueError);
      expect(userRepo.getById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when user does not exist', async () => {
      userRepo.getById.mockResolvedValue(null);
      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [new UUID().attributes.value], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const t1 = new UUID().attributes.value;
      const t2 = new UUID().attributes.value;
      const tenantIds = [t1, t2, t1, t2, defaultTenant.attributes.value];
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
        t1,
        t2,
      ]);

      const result = await service.assignTenantsToStaff(
        { userId: baseUserId, tenantIds, selectAll: false } as any,
        principal,
      );

      expect(userRepo.getById).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
      expect(result).toHaveLength(2);
      const returnedTenantIds = result.map(r => r.attributes.tenantId.attributes.value).sort();
      expect(returnedTenantIds).toEqual([t1, t2].sort());
      result.forEach(r => expect(r.attributes.userId.attributes.value).toBe(baseUserId));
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missingTenantId = new UUID().attributes.value;
      tenantRepo.getById.mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missingTenantId], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const missing1 = new UUID().attributes.value;
      const missing2 = new UUID().attributes.value;
      tenantRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(
        service.assignTenantsToStaff(
          { userId: baseUserId, tenantIds: [missing1, missing2], selectAll: false } as any,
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
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(),
          updatedBy: new UUID(),
        },
      );
      userRepo.getById.mockResolvedValue(existingUser);
      const keep1 = new UUID().attributes.value;
      const keep2 = new UUID().attributes.value;
      (staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable as any).mockResolvedValueOnce([
        keep1,
        keep2,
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
        { userId: existingUser.id.attributes.value, tenantIds: [], selectAll: true } as any,
        principal,
      );

      expect(result).toHaveLength(2);
      expect(staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable).toHaveBeenCalled();
      expect(staffTenantRepo.save).toHaveBeenCalledTimes(2);
    });
  });
});
