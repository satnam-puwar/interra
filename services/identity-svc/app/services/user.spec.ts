import { Group, Role } from '@domain/entities';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type {
  IGroupRepository,
  IOauth2Repository,
  ITenantRepository,
  IUserRepository,
  UserListData,
  UserListItems,
} from '@domain/interfaces';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { CreateUserPayload, UserListQuery } from '@domain/interfaces/user-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  BadValueError,
  NotFoundError,
  UniqueConstraintViolationError,
  UnprocessableEntityError,
} from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';
import type { ServiceConfig } from '@src/config';
import {
  createMockAuthorizationService,
  createMockGroupRepository,
  createMockOauth2Repository,
  createMockRoleRepository,
  createMockTenantRepository,
  createMockUserRepository,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserService } from './user';

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const attributes = {
    authId: new UUID(),
    tenantId: new UUID(),
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    phoneNumber: '+1234567890',
    isActive: true,
    isDeleted: false,
    isLocked: false,
    emailVerificationToken: null,
    emailVerified: true,
    ...overrides,
  };

  return new User(attributes, {
    id: new UUID(),
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: new UUID(),
    updatedBy: new UUID(),
  });
}

function createMockRole(overrides = {}): Role {
  return new Role(
    {
      name: 'Admin',
      description: 'Administrator role',
      moduleId: new UUID(),
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

function createMockGroup(overrides = {}): Group {
  return new Group(
    {
      name: 'Admins',
      description: 'Administrator group',
      tenantId: new UUID(),
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

// For repository interface (UserListData with UserListItems[])
function createMockUserListData(
  users: UserListItems[] = [createMockUserListItemsForRepo()],
  pagination = {
    total: 1,
    page: 1,
    limit: 20,
  },
): UserListData {
  return { users, pagination };
}

function createMockUserListItemsForRepo(overrides: Partial<UserListItems> = {}): UserListItems {
  return {
    id: new UUID().attributes.value,
    username: 'johndoe',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    phoneNumber: '+1234567890', // Optional string
    status: 'active',
    isActive: true,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    roles: [
      {
        id: new UUID().attributes.value,
        name: 'Admin',
        description: 'Administrator role',
        source: 'direct',
      },
    ],
    groups: [
      {
        id: new UUID().attributes.value,
        name: 'Admins',
        description: 'Administrator group',
      },
    ],
    ...overrides,
  };
}

function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: new UUID(),
    tenantId: new UUID(),
    ...overrides,
  } as Principal;
}
describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let authzMock: MockedObject<IAuthorizationService>;
  let service: UserService;

  const mockConfig: ServiceConfig = {
    server: {
      port: 3000,
      nodeEnv: 'test',
    },
    db: {
      pgConnectionString: 'postgresql://test',
    },
    jwt: {
      jwtSecret: 'test-secret',
    },
    auth: {
      casbinIgnoreAuthorization: true,
    },
    cors: {
      allowedOrigins: [],
    },
    nodeMailer: {
      service: 'test',
      email: 'test@example.com',
      password: 'test-password',
    },
    logging: {
      logLevel: 'error',
    },
    openApi: {
      info: {
        title: 'Identity Service API',
        version: '1.0.0',
      },
    },
    userActionId: 'test-user-action-id',
  };

  beforeEach(() => {
    userRepo = createMockUserRepository();
    roleRepo = createMockRoleRepository();
    groupRepo = createMockGroupRepository();
    externalAuthRepo = createMockOauth2Repository();
    tenantRepo = createMockTenantRepository();
    authzMock = createMockAuthorizationService();
    service = new UserService(mockConfig, userRepo, roleRepo, groupRepo, externalAuthRepo, authzMock, tenantRepo);
  });

  describe('getUserById', () => {
    it('returns user if found', async () => {
      const user = createMockUser();
      userRepo.getById.mockResolvedValue(user);
      const result = await service.getUserById(user.id.attributes.value);
      expect(result).toBe(user);
      expect(userRepo.getById).toHaveBeenCalledOnce();
    });

    it('returns null if user not found', async () => {
      userRepo.getById.mockResolvedValue(null);
      const result = await service.getUserById(new UUID().attributes.value);
      expect(result).toBeNull();
    });
  });

  describe('getUserByEmail', () => {
    it('returns user if found by email', async () => {
      const user = createMockUser();
      userRepo.getByEmail.mockResolvedValue(user);
      const result = await service.getUserByEmail(user.attributes.email);
      expect(result).toBe(user);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(user.attributes.email);
    });

    it('returns null if user not found by email', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const result = await service.getUserByEmail('nonexistent@example.com');
      expect(result).toBeNull();
    });
  });

  describe('activateUser', () => {
    it('activates an inactive user and sends re-enabled email', async () => {
      const inactiveUser = createMockUser({ isActive: false });
      const activatedUser = createMockUser({ isActive: true });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(inactiveUser);
      userRepo.save.mockResolvedValue(activatedUser);
      externalAuthRepo.sendAccountStatusEmail.mockResolvedValue();

      const result = await service.setUserStatus(inactiveUser.id.attributes.value, true, actorId);

      expect(result.attributes.isActive).toBe(true);
      expect(userRepo.save).toHaveBeenCalledOnce();
      expect(externalAuthRepo.sendAccountStatusEmail).toHaveBeenCalledWith(
        inactiveUser.attributes.authId,
        true, // status flag added
      );
    });

    it('continues activation even if re-enabled email fails', async () => {
      const inactiveUser = createMockUser({ isActive: false });
      const activatedUser = createMockUser({ isActive: true });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(inactiveUser);
      userRepo.save.mockResolvedValue(activatedUser);
      externalAuthRepo.sendAccountStatusEmail.mockRejectedValue(new Error('Email failure'));

      const result = await service.setUserStatus(inactiveUser.id.attributes.value, true, actorId);

      expect(result.attributes.isActive).toBe(true);
      expect(userRepo.save).toHaveBeenCalled();
      expect(externalAuthRepo.sendAccountStatusEmail).toHaveBeenCalledWith(inactiveUser.attributes.authId, true);
    });
  });

  describe('deactivateUser', () => {
    it('deactivates an active user and sends disabled email', async () => {
      const activeUser = createMockUser({ isActive: true });
      const deactivatedUser = createMockUser({ isActive: false });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(activeUser);
      userRepo.save.mockResolvedValue(deactivatedUser);
      externalAuthRepo.sendAccountStatusEmail.mockResolvedValue();

      const result = await service.setUserStatus(activeUser.id.attributes.value, false, actorId);

      expect(result.attributes.isActive).toBe(false);
      expect(userRepo.save).toHaveBeenCalledOnce();
      expect(externalAuthRepo.sendAccountStatusEmail).toHaveBeenCalledWith(
        activeUser.attributes.authId,
        false, // status flag added
      );
    });

    it('continues deactivation even if disabled email fails', async () => {
      const activeUser = createMockUser({ isActive: true });
      const deactivatedUser = createMockUser({ isActive: false });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(activeUser);
      userRepo.save.mockResolvedValue(deactivatedUser);
      externalAuthRepo.sendAccountStatusEmail.mockRejectedValue(new Error('Email failure'));

      const result = await service.setUserStatus(activeUser.id.attributes.value, false, actorId);

      expect(result.attributes.isActive).toBe(false);
      expect(userRepo.save).toHaveBeenCalled();
      expect(externalAuthRepo.sendAccountStatusEmail).toHaveBeenCalledWith(activeUser.attributes.authId, false);
    });
  });

  describe('createUser', () => {
    const validPayload: CreateUserPayload = {
      authId: new UUID().attributes.value,
      tenantId: new UUID(),
      firstName: 'John',
      middleName: 'A',
      lastName: 'Doe',
      email: 'john.doe@example.com',
      username: 'johndoe',
      phoneNumber: '+1234567890',
      password: 'password123',
      isActive: true,
      createdBy: new UUID().attributes.value,
      updatedBy: new UUID().attributes.value,
      roleIds: [new UUID().attributes.value],
      groupIds: [new UUID().attributes.value],
    };

    it('should create user with roles and groups successfully', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockUser = createMockUser();
      const fusionTenant = new UUID();
      const mockAuthResponse = { authId: new UUID(), email: validPayload.email } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: fusionTenant },
      } as any);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(mockGroup);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(validPayload);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(validPayload.username);
      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.groupIds![0]));
      expect(tenantRepo.getById).toHaveBeenCalledWith(validPayload.tenantId);
      expect(externalAuthRepo.createAuthExternalUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: validPayload.email,
          tenantId: fusionTenant,
        }),
      );
      const [[createAuthArg]] = externalAuthRepo.createAuthExternalUser.mock.calls;
      expect(createAuthArg.tenantId).toBe(fusionTenant);
      expect(userRepo.save).toHaveBeenCalledOnce();
    });

    it('should throw UniqueConstraintViolationError when user already exists with same email', async () => {
      const existingUser = createMockUser({ email: validPayload.email });

      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createUser(validPayload)).rejects.toThrow(UniqueConstraintViolationError);
      await expect(service.createUser(validPayload)).rejects.toThrow(
        `User with email ${validPayload.email} already exists`,
      );

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(externalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw UniqueConstraintViolationError when user already exists with same username', async () => {
      const existingUser = createMockUser({ username: validPayload.username });

      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(existingUser);

      await expect(service.createUser(validPayload)).rejects.toThrow(UniqueConstraintViolationError);
      await expect(service.createUser(validPayload)).rejects.toThrow(
        `User with username ${validPayload.username} already exists`,
      );

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(validPayload.username);
      expect(externalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when role not found', async () => {
      const mockAuthResponse = { authId: new UUID(), email: validPayload.email } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload)).rejects.toThrow(NotFoundError);

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(validPayload.username);
      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when group not found', async () => {
      const mockRole = createMockRole();
      const mockAuthResponse = { authId: new UUID(), email: validPayload.email } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload)).rejects.toThrow(NotFoundError);

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(validPayload.username);
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.groupIds![0]));
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should handle multiple roles and groups', async () => {
      const payloadWithMultiple = {
        ...validPayload,
        roleIds: [new UUID().attributes.value, new UUID().attributes.value],
        groupIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const mockRole1 = createMockRole({ name: 'Admin' });
      const mockRole2 = createMockRole({ name: 'User' });
      const mockGroup1 = createMockGroup({ name: 'Admins' });
      const mockGroup2 = createMockGroup({ name: 'Users' });
      const mockUser = createMockUser();

      const fusionTenant = new UUID();
      const mockAuthResponse = { authId: new UUID(), email: payloadWithMultiple.email } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: fusionTenant.attributes.value },
      } as any);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValueOnce(mockRole1).mockResolvedValueOnce(mockRole2);
      groupRepo.getById.mockResolvedValueOnce(mockGroup1).mockResolvedValueOnce(mockGroup2);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithMultiple);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultiple.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(payloadWithMultiple.username);
      expect(roleRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(tenantRepo.getById).toHaveBeenCalledWith(payloadWithMultiple.tenantId);
      expect(externalAuthRepo.createAuthExternalUser).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: fusionTenant.attributes.value }),
      );
      const [[arg]] = externalAuthRepo.createAuthExternalUser.mock.calls;
      expect(arg.tenantId).toBe(fusionTenant.attributes.value);
    });

    it('should handle empty role and group arrays', async () => {
      const payloadWithEmpty = {
        ...validPayload,
        roleIds: [],
        groupIds: [],
      };
      const mockUser = createMockUser();
      const fusionTenant = new UUID();
      const mockAuthResponse = { authId: new UUID(), email: payloadWithEmpty.email } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: fusionTenant.attributes.value },
      } as any);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithEmpty);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithEmpty.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(payloadWithEmpty.username);
      expect(roleRepo.getById).not.toHaveBeenCalled();
      expect(groupRepo.getById).not.toHaveBeenCalled();
      expect(tenantRepo.getById).toHaveBeenCalledWith(payloadWithEmpty.tenantId);
      expect(externalAuthRepo.createAuthExternalUser).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: fusionTenant.attributes.value }),
      );
      const [[carg]] = externalAuthRepo.createAuthExternalUser.mock.calls;
      expect(carg.tenantId).toBe(fusionTenant.attributes.value);
    });

    it('should include missing role IDs in error message', async () => {
      const payloadWithMultipleRoles = {
        ...validPayload,
        roleIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const mockAuthResponse = {
        authId: new UUID(),
        email: payloadWithMultipleRoles.email,
      } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleRoles)).rejects.toThrow(
        `Roles not found: ${payloadWithMultipleRoles.roleIds.join(', ')}`,
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultipleRoles.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(payloadWithMultipleRoles.username);
    });

    it('should include missing group IDs in error message', async () => {
      const mockRole = createMockRole();
      const payloadWithMultipleGroups = {
        ...validPayload,
        groupIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const mockAuthResponse = {
        authId: new UUID(),
        email: payloadWithMultipleGroups.email,
      } as any;

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      userRepo.getByUsername.mockResolvedValue(null); // Username doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleGroups)).rejects.toThrow(
        `Groups not found: ${payloadWithMultipleGroups.groupIds.join(', ')}`,
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultipleGroups.email);
      expect(userRepo.getByUsername).toHaveBeenCalledWith(payloadWithMultipleGroups.username);
    });

    it('should throw NotFoundError when tenant not found', async () => {
      const payload = { ...validPayload, roleIds: [], groupIds: [] };

      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      tenantRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(payload)).rejects.toThrow(NotFoundError);
      await expect(service.createUser(payload)).rejects.toThrow('Tenant not found');
      expect(tenantRepo.getById).toHaveBeenCalledWith(payload.tenantId);
      expect(externalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
    });

    it('should rollback external auth creation when saving internal user fails', async () => {
      const payload = { ...validPayload, roleIds: [], groupIds: [] };
      const fusionTenant = new UUID();
      const mockAuthResponse = { authId: new UUID(), email: payload.email } as any;

      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUsername.mockResolvedValue(null);
      tenantRepo.getById.mockResolvedValue({
        attributes: { externalAuthId: fusionTenant.attributes.value },
      } as any);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      // Simulate save failing after external user created
      userRepo.save.mockRejectedValue(new Error('DB save failed'));
      externalAuthRepo.deleteAuthExternalUser.mockResolvedValue(undefined);

      await expect(service.createUser(payload)).rejects.toThrow('DB save failed');

      // ensure external user is rolled back
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(mockAuthResponse.authId);
    });
  });

  describe('getUsers', () => {
    const tenantId = new UUID();

    it('should return user list with default parameters', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = { tenantId };
      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should validate and adjust pagination parameters', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 0, limit: 0 },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(query.pagination?.page).toBe(1);
      expect(query.pagination?.limit).toBe(20);
    });

    it('should limit maximum page size', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 1, limit: 150 },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(query.pagination?.limit).toBe(100);
    });

    it('should handle filtering parameters', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        filters: {
          status: ['active', 'disabled'],
          roleIds: [new UUID().attributes.value],
          groupIds: [new UUID().attributes.value],
          search: 'john',
        },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should handle sorting parameters', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        sort: { field: 'lastName', direction: 'desc' },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should validate role IDs format', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: ['invalid-uuid'] },
      };

      await expect(service.getUsers(query)).rejects.toThrow('Invalid role IDs: invalid-uuid');

      expect(userRepo.getUsers).not.toHaveBeenCalled();
    });

    it('should validate group IDs format', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { groupIds: ['invalid-uuid'] },
      };

      await expect(service.getUsers(query)).rejects.toThrow('Invalid group IDs: invalid-uuid');

      expect(userRepo.getUsers).not.toHaveBeenCalled();
    });

    it('should handle multiple invalid UUIDs', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: ['invalid-uuid-1', 'invalid-uuid-2'] },
      };

      await expect(service.getUsers(query)).rejects.toThrow('Invalid role IDs: invalid-uuid-1, invalid-uuid-2');
    });

    it('should pass valid UUIDs through validation', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const validRoleId = new UUID().attributes.value;
      const validGroupId = new UUID().attributes.value;

      const query: UserListQuery = {
        tenantId,
        filters: {
          roleIds: [validRoleId],
          groupIds: [validGroupId],
        },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should handle empty filter arrays', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        filters: {
          roleIds: [],
          groupIds: [],
        },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should handle repository errors', async () => {
      userRepo.getUsers.mockRejectedValue(new Error('Database connection failed'));

      const query: UserListQuery = { tenantId };

      await expect(service.getUsers(query)).rejects.toThrow('Database connection failed');
    });

    it('should return empty list when no users found', async () => {
      const mockResponse = createMockUserListData([], { total: 0, page: 1, limit: 20 });
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = { tenantId };
      const result = await service.getUsers(query);

      expect(result.users).toEqual([]);
      expect(result.pagination.total).toBe(0);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
    });

    it('should handle complex query with all parameters', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 2, limit: 10 },
        sort: { field: 'username', direction: 'asc' },
        filters: {
          status: ['active'],
          roleIds: [new UUID().attributes.value],
          groupIds: [new UUID().attributes.value],
          search: 'doe',
        },
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
      expect(userRepo.getUsers).toHaveBeenCalledWith(query);
    });

    it('should validate notInGroup UUID format', async () => {
      const badQuery: any = {
        tenantId: new UUID(),
        filters: { notInGroup: 'not-a-uuid' },
      };

      await expect(service.getUsers(badQuery)).rejects.toThrow('Invalid group IDs: not-a-uuid');
    });

    it('should preserve original query object', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const originalQuery: UserListQuery = {
        tenantId,
        pagination: { page: 5, limit: 50 },
      };

      // Make a copy to compare later
      const expectedQuery = { ...originalQuery };

      await service.getUsers(originalQuery);

      expect(originalQuery).toEqual(expectedQuery);
    });

    it('should handle undefined pagination gracefully', async () => {
      const mockResponse = createMockUserListData();
      userRepo.getUsers.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        // pagination is omitted, which is allowed
      };

      const result = await service.getUsers(query);

      expect(result).toEqual(mockResponse);
    });
  });

  describe('deleteUser', () => {
    describe('extendAccountExpiry', () => {
      it('extends expiry when users found and newExpiry is valid', async () => {
        const id = new UUID();
        const principal = { tenantId: new UUID(), userId: new UUID() } as any;
        const newExpiry = new Date(Date.now() + 1000 * 60 * 60);

        userRepo.getUsersByIds.mockResolvedValue([createMockUser()]);
        // service updates individual users and saves them; it does not call a repo-level extendAccountExpiry
        await service.extendAccountExpiry([id], newExpiry, principal, principal.tenantId);

        expect(userRepo.getUsersByIds).toHaveBeenCalledWith([id], principal.tenantId);
        expect(userRepo.save).toHaveBeenCalledTimes(1);
        const [[savedUser]] = userRepo.save.mock.calls;
        expect((savedUser as any).attributes.accountExpiry).toEqual(newExpiry);
      });

      it('throws NotFoundError when any user id is missing', async () => {
        const id = new UUID();
        const principal = { tenantId: new UUID(), userId: new UUID() } as any;
        userRepo.getUsersByIds.mockResolvedValue([]);

        await expect(
          service.extendAccountExpiry([id], new Date(Date.now() + 1000), principal, principal.tenantId),
        ).rejects.toThrow(NotFoundError);
      });

      it('throws when new expiry is not in the future', async () => {
        const id = new UUID();
        const principal = { tenantId: new UUID(), userId: new UUID() } as any;
        const past = new Date(Date.now() - 1000);
        userRepo.getUsersByIds.mockResolvedValue([createMockUser()]);

        await expect(service.extendAccountExpiry([id], past, principal, principal.tenantId)).rejects.toThrow(
          UnprocessableEntityError,
        );
      });

      it('throws when account expiry would be shortened by new date', async () => {
        const id = new UUID();
        const principal = { tenantId: new UUID(), userId: new UUID() } as any;
        const currentExpiry = new Date(Date.now() + 1000 * 60 * 10); // 10min
        const newExpiry = new Date(Date.now() + 1000 * 60 * 20); // 20min (per current impl this triggers)

        const userWithExpiry = createMockUser({});
        // attach accountExpiry property expected by service
        (userWithExpiry as any).attributes.accountExpiry = newExpiry;

        userRepo.getUsersByIds.mockResolvedValue([userWithExpiry]);

        await expect(service.extendAccountExpiry([id], currentExpiry, principal, principal.tenantId)).rejects.toThrow(
          UnprocessableEntityError,
        );
      });
    });
    it('should delete user successfully', async () => {
      const userToDelete = createMockUser({
        email: 'user@example.com',
        username: 'user123',
        isActive: true,
      });
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.deleteAuthExternalUser.mockResolvedValue(undefined);

      const deleteSpy = vi.spyOn(userToDelete, 'delete');

      const result = await service.deleteUser(userId, actorId);

      expect(result).toBe(userToDelete);
      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(userToDelete.attributes.authId);
      expect(deleteSpy).toHaveBeenCalledWith(actorId);
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
    });

    it('should throw NotFoundError when user does not exist', async () => {
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(null);

      await expect(service.deleteUser(userId, actorId)).rejects.toThrow(NotFoundError);
      await expect(service.deleteUser(userId, actorId)).rejects.toThrow(
        `User with ID ${userId.attributes.value} not found`,
      );

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should handle user repository save errors', async () => {
      const userToDelete = createMockUser();
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(userToDelete);
      externalAuthRepo.deleteAuthExternalUser.mockResolvedValue(undefined);
      userRepo.save.mockRejectedValue(new Error('Database save failed'));

      await expect(service.deleteUser(userId, actorId)).rejects.toThrow('Database save failed');

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(userToDelete.attributes.authId);
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
    });

    it('should handle external auth repository errors', async () => {
      const userToDelete = createMockUser();
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(userToDelete);
      externalAuthRepo.deleteAuthExternalUser.mockRejectedValue(new Error('External auth service unavailable'));

      await expect(service.deleteUser(userId, actorId)).rejects.toThrow('External auth service unavailable');

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(userToDelete.attributes.authId);
    });

    it('should use actor ID for delete method call', async () => {
      const userToDelete = createMockUser();
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.deleteAuthExternalUser.mockResolvedValue(undefined);

      const deleteSpy = vi.spyOn(userToDelete, 'delete');

      await service.deleteUser(userId, actorId);

      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(userToDelete.attributes.authId);
      expect(deleteSpy).toHaveBeenCalledWith(actorId);
    });
  });

  describe('adminInitiatePasswordReset', () => {
    it('should successfully initiate password reset for an active user', async () => {
      const targetUser = createMockUser({
        email: 'target@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockResolvedValue(undefined);
      userRepo.savePasswordResetRequest.mockResolvedValue(undefined);

      await service.adminInitiatePasswordReset(userId, principal);

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledWith({
        email: targetUser.attributes.email,
      });
      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'success');
      expect(authzMock.enforceOrThrow).toHaveBeenCalledWith(principal, 'user:reset-password', {
        kind: 'user',
        tenant: principal.tenantId,
        service: SERVICE_NAME,
        uri: `tenant/${principal.tenantId.attributes.value}/users/${userId.attributes.value}`,
      });
    });

    it('should throw NotFoundError when user does not exist', async () => {
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(null);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow(NotFoundError);
      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow('User not found');

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).not.toHaveBeenCalled();
    });

    it('should throw BadValueError when user is inactive', async () => {
      const inactiveUser = createMockUser({
        email: 'inactive@example.com',
        isActive: false,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(inactiveUser);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow(BadValueError);
      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow(
        'Cannot process password reset for inactive accounts',
      );

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).not.toHaveBeenCalled();
    });

    it('should handle external auth service errors and log failure', async () => {
      const targetUser = createMockUser({
        email: 'target@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockRejectedValue(new Error('External auth service unavailable'));
      userRepo.savePasswordResetRequest.mockResolvedValue(undefined);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow(
        'External auth service unavailable',
      );

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledWith({
        email: targetUser.attributes.email,
      });
      // Should still log the failure
      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'failed');
    });

    it('should call external auth with correct parameters', async () => {
      const targetUser = createMockUser({
        email: 'test@example.com',
        authId: new UUID(),
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockResolvedValue(undefined);
      userRepo.savePasswordResetRequest.mockResolvedValue(undefined);

      await service.adminInitiatePasswordReset(userId, principal);

      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledWith({
        email: targetUser.attributes.email,
      });
      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledTimes(1);
    });

    it('should log success status after successful password reset', async () => {
      const targetUser = createMockUser({
        email: 'test@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockResolvedValue(undefined);
      userRepo.savePasswordResetRequest.mockResolvedValue(undefined);

      await service.adminInitiatePasswordReset(userId, principal);

      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'success');
    });

    it('should log failure status after failed password reset', async () => {
      const targetUser = createMockUser({
        email: 'test@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockRejectedValue(new Error('Auth service down'));
      userRepo.savePasswordResetRequest.mockResolvedValue(undefined);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow();

      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'failed');
    });

    it('should propagate audit logging error when external auth succeeds but savePasswordResetRequest fails', async () => {
      const targetUser = createMockUser({
        email: 'target@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();
      const auditError = new Error('Database connection failed');

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockResolvedValue(undefined);
      userRepo.savePasswordResetRequest.mockRejectedValue(auditError);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow('Database connection failed');

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledWith({
        email: targetUser.attributes.email,
      });
      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'success');
    });

    it('should propagate audit logging error when both external auth and savePasswordResetRequest fail', async () => {
      const targetUser = createMockUser({
        email: 'target@example.com',
        isActive: true,
      });
      const userId = new UUID();
      const principal = createMockPrincipal();
      const externalAuthError = new Error('External auth service unavailable');
      const auditError = new Error('Database connection failed');

      userRepo.getById.mockResolvedValue(targetUser);
      externalAuthRepo.sendForgotPasswordUrl.mockRejectedValue(externalAuthError);
      userRepo.savePasswordResetRequest.mockRejectedValue(auditError);

      await expect(service.adminInitiatePasswordReset(userId, principal)).rejects.toThrow('Database connection failed');

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.sendForgotPasswordUrl).toHaveBeenCalledWith({
        email: targetUser.attributes.email,
      });
      expect(userRepo.savePasswordResetRequest).toHaveBeenCalledWith(userId, principal.userId, 'failed');
    });
  });
});
