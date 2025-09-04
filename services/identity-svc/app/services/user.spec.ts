import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { Role, Group } from '@domain/entities';
import type {
  IUserRepository,
  IGroupRepository,
  UserListData,
  UserListItems,
  IOauth2Repository,
} from '@domain/interfaces';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IInvitationRepository, InvitationData } from '@domain/interfaces/invitation-repo';
import type {
  UserListQuery,
  CreateUserPayload,
  CreateInvitationLinkPayload,
  InvitationTargetAudience,
} from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';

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

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
  };
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRolesByTenant: vi.fn(),
  };
}

function mockGroupRepo(): MockedObject<IGroupRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    getByTenantId: vi.fn(),
  };
}
function mockExternalAuthRepo(): MockedObject<IOauth2Repository> {
  return {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
  };
}

function mockInvitationRepo(): MockedObject<IInvitationRepository> {
  return {
    createInvitation: vi.fn(),
    getInvitationByToken: vi.fn(),
    getInvitationById: vi.fn(),
    revokeInvitation: vi.fn(),
    updateLastUsed: vi.fn(),
  };
}

function createMockInvitationData(overrides: Partial<InvitationData> = {}): InvitationData {
  return {
    id: new UUID().attributes.value,
    tenantId: new UUID().attributes.value,
    purpose: 'Test invitation',
    token: 'test-token-123',
    targetAudience: 'MY_AGENCY_USERS',
    expiresAt: new Date('2025-12-31T23:59:59.999Z'),
    revokedAt: null,
    revokedBy: null,
    lastUsedAt: null,
    createdAt: new Date('2025-09-04T10:00:00.000Z'),
    updatedAt: new Date('2025-09-04T10:00:00.000Z'),
    createdBy: new UUID().attributes.value,
    updatedBy: new UUID().attributes.value,
    isDeleted: false,
    roleIds: [],
    groupIds: [],
    ...overrides,
  } as InvitationData;
}

describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let invitationRepo: MockedObject<IInvitationRepository>;
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    groupRepo = mockGroupRepo();
    externalAuthRepo = mockExternalAuthRepo();
    invitationRepo = mockInvitationRepo();
    service = new UserService(userRepo, roleRepo, groupRepo, externalAuthRepo, invitationRepo);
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
    it('activates an inactive user', async () => {
      const inactiveUser = createMockUser({ isActive: false });
      const activatedUser = createMockUser({ isActive: true });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(inactiveUser);
      userRepo.save.mockResolvedValue(activatedUser);

      const result = await service.setUserStatus(inactiveUser.id.attributes.value, true, actorId);

      expect(result.attributes.isActive).toBe(true);
      expect(userRepo.save).toHaveBeenCalledOnce();
    });
  });

  describe('deactivateUser', () => {
    it('deactivates an active user', async () => {
      const activeUser = createMockUser({ isActive: true });
      const deactivatedUser = createMockUser({ isActive: false });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(activeUser);
      userRepo.save.mockResolvedValue(deactivatedUser);

      const result = await service.setUserStatus(activeUser.id.attributes.value, false, actorId);

      expect(result.attributes.isActive).toBe(false);
      expect(userRepo.save).toHaveBeenCalledOnce();
    });
  });

  describe('createUser', () => {
    const validPayload: CreateUserPayload = {
      authId: new UUID().attributes.value,
      tenantId: new UUID().attributes.value,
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
      const mockAuthResponse = { authId: new UUID().attributes.value, email: validPayload.email };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(mockGroup);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(validPayload);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.groupIds![0]));
      expect(userRepo.save).toHaveBeenCalledOnce();
    });

    it('should throw UniqueConstraintViolationError when user already exists', async () => {
      const existingUser = createMockUser({ email: validPayload.email });

      userRepo.getByEmail.mockResolvedValue(existingUser);

      await expect(service.createUser(validPayload)).rejects.toThrow(
        UniqueConstraintViolationError,
      );
      await expect(service.createUser(validPayload)).rejects.toThrow(
        `User with email ${validPayload.email} already exists`,
      );

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(externalAuthRepo.createAuthExternalUser).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when role not found', async () => {
      const mockAuthResponse = { authId: new UUID().attributes.value, email: validPayload.email };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload)).rejects.toThrow(NotFoundError);

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when group not found', async () => {
      const mockRole = createMockRole();
      const mockAuthResponse = { authId: new UUID().attributes.value, email: validPayload.email };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload)).rejects.toThrow(NotFoundError);

      expect(userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email);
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

      const mockAuthResponse = {
        authId: new UUID().attributes.value,
        email: payloadWithMultiple.email,
      };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValueOnce(mockRole1).mockResolvedValueOnce(mockRole2);
      groupRepo.getById.mockResolvedValueOnce(mockGroup1).mockResolvedValueOnce(mockGroup2);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithMultiple);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultiple.email);
      expect(roleRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
    });

    it('should handle empty role and group arrays', async () => {
      const payloadWithEmpty = {
        ...validPayload,
        roleIds: [],
        groupIds: [],
      };
      const mockUser = createMockUser();
      const mockAuthResponse = {
        authId: new UUID().attributes.value,
        email: payloadWithEmpty.email,
      };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithEmpty);

      expect(result).toBe(mockUser);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithEmpty.email);
      expect(roleRepo.getById).not.toHaveBeenCalled();
      expect(groupRepo.getById).not.toHaveBeenCalled();
    });

    it('should include missing role IDs in error message', async () => {
      const payloadWithMultipleRoles = {
        ...validPayload,
        roleIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const mockAuthResponse = {
        authId: new UUID().attributes.value,
        email: payloadWithMultipleRoles.email,
      };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleRoles)).rejects.toThrow(
        `Roles not found: ${payloadWithMultipleRoles.roleIds.join(', ')}`,
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultipleRoles.email);
    });

    it('should include missing group IDs in error message', async () => {
      const mockRole = createMockRole();
      const payloadWithMultipleGroups = {
        ...validPayload,
        groupIds: [new UUID().attributes.value, new UUID().attributes.value],
      };

      const mockAuthResponse = {
        authId: new UUID().attributes.value,
        email: payloadWithMultipleGroups.email,
      };

      userRepo.getByEmail.mockResolvedValue(null); // User doesn't exist
      externalAuthRepo.createAuthExternalUser.mockResolvedValue(mockAuthResponse);
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleGroups)).rejects.toThrow(
        `Groups not found: ${payloadWithMultipleGroups.groupIds.join(', ')}`,
      );
      expect(userRepo.getByEmail).toHaveBeenCalledWith(payloadWithMultipleGroups.email);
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

      await expect(service.getUsers(query)).rejects.toThrow(
        'Invalid role IDs: invalid-uuid-1, invalid-uuid-2',
      );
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
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
      );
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
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
      );
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
    });

    it('should handle external auth repository errors', async () => {
      const userToDelete = createMockUser();
      const userId = new UUID();
      const actorId = new UUID();

      userRepo.getById.mockResolvedValue(userToDelete);
      externalAuthRepo.deleteAuthExternalUser.mockRejectedValue(
        new Error('External auth service unavailable'),
      );

      await expect(service.deleteUser(userId, actorId)).rejects.toThrow(
        'External auth service unavailable',
      );

      expect(userRepo.getById).toHaveBeenCalledWith(userId);
      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
      );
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

      expect(externalAuthRepo.deleteAuthExternalUser).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
      );
      expect(deleteSpy).toHaveBeenCalledWith(actorId);
    });
  });

  describe('createInvitationLink', () => {
    it('should create invitation link successfully with minimal payload', async () => {
      const mockInvitation = createMockInvitationData();
      const payload: CreateInvitationLinkPayload = {
        tenantId: mockInvitation.tenantId,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        createdBy: mockInvitation.createdBy,
        updatedBy: mockInvitation.updatedBy,
      };

      invitationRepo.createInvitation.mockResolvedValue(mockInvitation);

      const result = await service.createInvitationLink(payload);

      expect(invitationRepo.createInvitation).toHaveBeenCalledTimes(1);
      expect(invitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: expect.any(UUID),
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date('2025-12-31T23:59:59.999Z'),
          token: expect.any(String),
          createdBy: expect.any(UUID),
          updatedBy: expect.any(UUID),
        }),
      );

      expect(result).toEqual({
        invitationData: mockInvitation,
        invitationUrl: expect.stringContaining('/invite/'),
      });
    });

    it('should create invitation with purpose', async () => {
      const mockInvitation = createMockInvitationData({
        purpose: 'Team invitation',
      });
      const payload: CreateInvitationLinkPayload = {
        tenantId: mockInvitation.tenantId,
        purpose: 'Team invitation',
        targetAudience: 'EXTERNAL_INTERRA_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        createdBy: mockInvitation.createdBy,
        updatedBy: mockInvitation.updatedBy,
      };

      invitationRepo.createInvitation.mockResolvedValue(mockInvitation);

      const result = await service.createInvitationLink(payload);

      expect(invitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          purpose: 'Team invitation',
        }),
      );

      expect(result.invitationData.purpose).toBe('Team invitation');
    });

    it('should create invitation with roles and validate them', async () => {
      const roleId1 = new UUID().attributes.value;
      const roleId2 = new UUID().attributes.value;
      const role1 = createMockRole({ name: 'Admin' });
      const role2 = createMockRole({ name: 'User' });

      const mockInvitation = createMockInvitationData({
        roleIds: [roleId1, roleId2],
      });

      const payload: CreateInvitationLinkPayload = {
        tenantId: mockInvitation.tenantId,
        targetAudience: 'ANY_AUTHENTICATED_USER',
        expiresAt: '2025-12-31T23:59:59.999Z',
        roleIds: [roleId1, roleId2],
        createdBy: mockInvitation.createdBy,
        updatedBy: mockInvitation.updatedBy,
      };

      roleRepo.getById.mockImplementation(async (id: UUID) => {
        if (id.attributes.value === roleId1) return Promise.resolve(role1);
        if (id.attributes.value === roleId2) return Promise.resolve(role2);
        return Promise.resolve(null);
      });

      invitationRepo.createInvitation.mockResolvedValue(mockInvitation);

      const result = await service.createInvitationLink(payload);

      expect(roleRepo.getById).toHaveBeenCalledTimes(2);
      expect(invitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          roleIds: [roleId1, roleId2],
        }),
      );

      expect(result.invitationData.roleIds).toEqual([roleId1, roleId2]);
    });

    it('should create invitation with groups and validate them', async () => {
      const groupId1 = new UUID().attributes.value;
      const groupId2 = new UUID().attributes.value;
      const group1 = createMockGroup({ name: 'Admins' });
      const group2 = createMockGroup({ name: 'Users' });

      const mockInvitation = createMockInvitationData({
        groupIds: [groupId1, groupId2],
      });

      const payload: CreateInvitationLinkPayload = {
        tenantId: mockInvitation.tenantId,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        groupIds: [groupId1, groupId2],
        createdBy: mockInvitation.createdBy,
        updatedBy: mockInvitation.updatedBy,
      };

      groupRepo.getById.mockImplementation(async (id: UUID) => {
        if (id.attributes.value === groupId1) return Promise.resolve(group1);
        if (id.attributes.value === groupId2) return Promise.resolve(group2);
        return Promise.resolve(null);
      });

      invitationRepo.createInvitation.mockResolvedValue(mockInvitation);

      const result = await service.createInvitationLink(payload);

      expect(groupRepo.getById).toHaveBeenCalledTimes(2);
      expect(invitationRepo.createInvitation).toHaveBeenCalledWith(
        expect.objectContaining({
          groupIds: [groupId1, groupId2],
        }),
      );

      expect(result.invitationData.groupIds).toEqual([groupId1, groupId2]);
    });

    it('should throw error when role not found', async () => {
      const roleId = new UUID().attributes.value;
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        roleIds: [roleId],
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      roleRepo.getById.mockResolvedValue(null);

      await expect(service.createInvitationLink(payload)).rejects.toThrow(
        new NotFoundError(`Roles not found: ${roleId}`),
      );

      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(roleId));
      expect(invitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw error when group not found', async () => {
      const groupId = new UUID().attributes.value;
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        groupIds: [groupId],
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      groupRepo.getById.mockResolvedValue(null);

      await expect(service.createInvitationLink(payload)).rejects.toThrow(
        new NotFoundError(`Groups not found: ${groupId}`),
      );

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(groupId));
      expect(invitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should throw error when multiple roles not found', async () => {
      const roleId1 = new UUID().attributes.value;
      const roleId2 = new UUID().attributes.value;
      const roleId3 = new UUID().attributes.value;
      const role2 = createMockRole();

      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        roleIds: [roleId1, roleId2, roleId3],
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      roleRepo.getById.mockImplementation(async (id: UUID) => {
        if (id.attributes.value === roleId2) return Promise.resolve(role2);
        return Promise.resolve(null);
      });

      await expect(service.createInvitationLink(payload)).rejects.toThrow(
        new NotFoundError(`Roles not found: ${roleId1}, ${roleId3}`),
      );

      expect(roleRepo.getById).toHaveBeenCalledTimes(3);
      expect(invitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should generate unique token for each invitation', async () => {
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      const mockInvitation1 = createMockInvitationData({ token: 'token1' });
      const mockInvitation2 = createMockInvitationData({ token: 'token2' });

      invitationRepo.createInvitation
        .mockResolvedValueOnce(mockInvitation1)
        .mockResolvedValueOnce(mockInvitation2);

      const result1 = await service.createInvitationLink(payload);
      const result2 = await service.createInvitationLink(payload);

      expect(invitationRepo.createInvitation).toHaveBeenCalledTimes(2);

      const [[firstCall]] = invitationRepo.createInvitation.mock.calls;
      const [, [secondCall]] = invitationRepo.createInvitation.mock.calls;

      expect(firstCall.token).not.toEqual(secondCall.token);
      expect(result1.invitationData.token).not.toEqual(result2.invitationData.token);
    });

    it('should generate invitation URL with correct format', async () => {
      const mockInvitation = createMockInvitationData();

      const payload: CreateInvitationLinkPayload = {
        tenantId: mockInvitation.tenantId,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        createdBy: mockInvitation.createdBy,
        updatedBy: mockInvitation.updatedBy,
      };

      invitationRepo.createInvitation.mockImplementation(async data => {
        const invitation = createMockInvitationData({
          token: data.token,
        });
        return Promise.resolve(invitation);
      });

      const result = await service.createInvitationLink(payload);

      expect(result.invitationUrl).toMatch(/^https?:\/\/.+\/invite\/[a-f0-9]{64}$/);
      expect(result.invitationUrl).toContain(result.invitationData.token);
    });

    it('should handle invitation repository errors', async () => {
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      invitationRepo.createInvitation.mockRejectedValue(new Error('Database error'));

      await expect(service.createInvitationLink(payload)).rejects.toThrow('Database error');

      expect(invitationRepo.createInvitation).toHaveBeenCalledTimes(1);
    });

    it('should validate UUID format for role IDs', async () => {
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        roleIds: ['invalid-uuid'],
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      // The validateUUIDs function should throw an error for invalid UUID format
      await expect(service.createInvitationLink(payload)).rejects.toThrow();

      expect(invitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should validate UUID format for group IDs', async () => {
      const payload: CreateInvitationLinkPayload = {
        tenantId: new UUID().attributes.value,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: '2025-12-31T23:59:59.999Z',
        groupIds: ['invalid-uuid'],
        createdBy: new UUID().attributes.value,
        updatedBy: new UUID().attributes.value,
      };

      // The validateUUIDs function should throw an error for invalid UUID format
      await expect(service.createInvitationLink(payload)).rejects.toThrow();

      expect(invitationRepo.createInvitation).not.toHaveBeenCalled();
    });

    it('should handle all target audience types', async () => {
      const targetAudiences: InvitationTargetAudience[] = [
        'MY_AGENCY_USERS',
        'EXTERNAL_INTERRA_USERS',
        'ANY_AUTHENTICATED_USER',
      ];

      for (const audience of targetAudiences) {
        const mockInvitation = createMockInvitationData({ targetAudience: audience });
        const payload: CreateInvitationLinkPayload = {
          tenantId: mockInvitation.tenantId,
          targetAudience: audience,
          expiresAt: '2025-12-31T23:59:59.999Z',
          createdBy: mockInvitation.createdBy,
          updatedBy: mockInvitation.updatedBy,
        };

        invitationRepo.createInvitation.mockResolvedValue(mockInvitation);

        const result = await service.createInvitationLink(payload);

        expect(result.invitationData.targetAudience).toBe(audience);
      }

      expect(invitationRepo.createInvitation).toHaveBeenCalledTimes(3);
    });
  });
});
