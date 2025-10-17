import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { StaffService } from './staff';
import { User, Role, Group } from '@domain/entities';
import type { IStaffTenantRepository } from '@domain/interfaces/staff-tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError, BadValueError } from '@intterra/errors';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
    // removed getFusionAuthTenantId
  };
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRolesByTenant: vi.fn(),
    getRoleById: vi.fn(),
    getRolesByModules: vi.fn(),
  };
}

function mockGroupRepo(): MockedObject<IGroupRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    getByTenantId: vi.fn(),
    getGroupMembers: vi.fn(),
    getGroupByIdAndTenant: vi.fn(),
    validateUsersExistAndBelongToTenant: vi.fn(),
    addUsersToGroup: vi.fn(),
    isUserMemberOfGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
  };
}

function mockExternalAuthRepo(): MockedObject<IOauth2Repository> {
  return {
    createAuthExternalUser: vi.fn(),
    getLogoutUrl: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    createExternalTenant: vi.fn(),
    deleteExternalTenant: vi.fn(),
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
  };
}

function mockTenantRepo(): MockedObject<ITenantRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    getTenantModules: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    enableModuleForTenant: vi.fn(),
    delete: vi.fn(),
    searchTenantsWithModules: vi.fn(),
  } as any;
}

describe('StaffService', () => {
  let authz: MockedObject<IAuthorizationService>;
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let service: StaffService;
  let staffTenantRepo: MockedObject<IStaffTenantRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;

  beforeEach(() => {
    authz = { enforceOrThrow: vi.fn() } as unknown as MockedObject<IAuthorizationService>;
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    groupRepo = mockGroupRepo();
    externalAuthRepo = mockExternalAuthRepo();
    staffTenantRepo = {
      save: vi.fn(),
      getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
      getAllTenantIds: vi.fn(),
    } as unknown as MockedObject<IStaffTenantRepository>;
    tenantRepo = {
      getById: vi.fn(),
      searchTenantsWithModules: vi.fn(),
    } as unknown as MockedObject<ITenantRepository>;
    service = new StaffService(
      authz,
      userRepo,
      roleRepo,
      groupRepo,
      externalAuthRepo,
      staffTenantRepo,
      tenantRepo,
    );
  });

  describe('createStaff', () => {
    const basePayload = {
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@example.com',
      username: 'johndoe',
      password: 'Password123',
      phoneNumber: '+1234567890',
      tenantId: new UUID().attributes.value,
      createdBy: new UUID().attributes.value,
      updatedBy: new UUID().attributes.value,
      isActive: true,
      roleIds: [] as string[],
      groupIds: [] as string[],
    };

    it('creates staff successfully without roles or groups', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const faTenantUUID = new UUID();
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);
      externalAuthRepo.createAuthExternalStaff.mockResolvedValue({
        authId: new UUID(),
        email: basePayload.email,
      } as any);
      const mockUser = new User(
        {
          authId: new UUID(),
          tenantId: new UUID(basePayload.tenantId),
          firstName: basePayload.firstName,
          middleName: null,
          lastName: basePayload.lastName,
          email: basePayload.email,
          username: basePayload.username,
          phoneNumber: basePayload.phoneNumber,
          emailVerified: true,
          isActive: true,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID(basePayload.createdBy),
          updatedBy: new UUID(basePayload.updatedBy),
        },
      );
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createStaff(basePayload);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(basePayload.email);
      const [[createAuthArg]] = externalAuthRepo.createAuthExternalStaff.mock.calls;
      expect(createAuthArg.tenantId.attributes.value).toBe(faTenantUUID.attributes.value);
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('throws UniqueConstraintViolationError if email already exists', async () => {
      const existingUser = {} as User;
      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createStaff(basePayload)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
    });

    it('attaches roles when valid roleIds provided', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const faTenantUUID = new UUID();
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);

      const roleId = new UUID().attributes.value;
      const mockRole = Role.create(
        { name: 'Manager', description: 'Manages things', moduleId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );
      roleRepo.getById.mockResolvedValue(mockRole);

      const payloadWithRole = { ...basePayload, roleIds: [roleId] };

      externalAuthRepo.createAuthExternalStaff.mockResolvedValue({
        authId: new UUID(),
        email: basePayload.email,
      } as any);

      const mockUser = {} as User;
      userRepo.save.mockResolvedValue(mockUser);

      await service.createStaff(payloadWithRole);

      expect(roleRepo.getById).toHaveBeenCalledWith(expect.any(UUID));
      const [[createAuthArg2]] = externalAuthRepo.createAuthExternalStaff.mock.calls;
      expect(createAuthArg2.tenantId.attributes.value).toBe(faTenantUUID.attributes.value);
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('throws NotFoundError if any role not found', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      roleRepo.getById.mockResolvedValue(null);

      const payloadWithRole = { ...basePayload, roleIds: [new UUID().attributes.value] };

      await expect(service.createStaff(payloadWithRole)).rejects.toThrow(NotFoundError);
    });

    it('attaches groups when valid groupIds provided', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const faTenantUUID = new UUID();
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: faTenantUUID.attributes.value },
      } as any);

      const groupId = new UUID().attributes.value;
      const mockGroup = Group.create(
        { name: 'Team A', description: 'Test group', tenantId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );
      groupRepo.getById.mockResolvedValue(mockGroup);

      const payloadWithGroup = { ...basePayload, groupIds: [groupId] };

      externalAuthRepo.createAuthExternalStaff.mockResolvedValue({
        authId: new UUID(),
        email: basePayload.email,
      } as any);

      const mockUser = {} as User;
      userRepo.save.mockResolvedValue(mockUser);

      await service.createStaff(payloadWithGroup);

      expect(groupRepo.getById).toHaveBeenCalledWith(expect.any(UUID));
      const [[createAuthArg]] = externalAuthRepo.createAuthExternalStaff.mock.calls;
      expect(createAuthArg.tenantId.attributes.value).toBe(faTenantUUID.attributes.value);
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('throws NotFoundError if any group not found', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      groupRepo.getById.mockResolvedValue(null);

      const payloadWithGroup = { ...basePayload, groupIds: [new UUID().attributes.value] };

      await expect(service.createStaff(payloadWithGroup)).rejects.toThrow(NotFoundError);
    });

    it('handles external auth repo failure gracefully', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: new UUID().attributes.value },
      } as any);

      externalAuthRepo.createAuthExternalStaff.mockRejectedValue(new Error('External auth failed'));

      await expect(service.createStaff(basePayload)).rejects.toThrow('External auth failed');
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
