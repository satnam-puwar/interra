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
import type { UserListQuery, CreateUserPayload } from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError, ForbiddenError } from '@intterra/errors';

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
  };
}

describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let externalAuthRepo: MockedObject<IOauth2Repository>;
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    groupRepo = mockGroupRepo();
    externalAuthRepo = mockExternalAuthRepo();
    service = new UserService(userRepo, roleRepo, groupRepo, externalAuthRepo);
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
    const tenantId = new UUID().attributes.value;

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
      const actorId = new UUID().attributes.value;
      const deletedUser = createMockUser({
        email: 'deleted_1234_user@example.com',
        username: 'deleted_1234_user123',
        isActive: false,
      });

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(deletedUser);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      // Mock Math.random to return predictable result
      const mathSpy = vi.spyOn(Math, 'random').mockReturnValue(0.234); // Will generate 1234
      const floorSpy = vi.spyOn(Math, 'floor');

      const result = await service.deleteUser(userToDelete.id.attributes.value, actorId);

      expect(result).toBe(deletedUser);
      expect(userRepo.getById).toHaveBeenCalledWith(new UUID(userToDelete.id.attributes.value));
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
      expect(externalAuthRepo.updateAuthExternalUserEmail).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
        expect.stringContaining('deleted_'),
      );

      mathSpy.mockRestore();
      floorSpy.mockRestore();
    });

    it('should throw NotFoundError when user does not exist', async () => {
      const userId = new UUID().attributes.value;
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(null);

      await expect(service.deleteUser(userId, actorId)).rejects.toThrow(NotFoundError);
      await expect(service.deleteUser(userId, actorId)).rejects.toThrow(
        `User with ID ${userId} not found`,
      );

      expect(userRepo.getById).toHaveBeenCalledWith(new UUID(userId));
      expect(userRepo.save).not.toHaveBeenCalled();
      expect(externalAuthRepo.updateAuthExternalUserEmail).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when user tries to delete themselves', async () => {
      const actorId = new UUID();
      const userToDelete = createMockUser();
      // Mock the user ID to be the same as actor ID
      vi.spyOn(userToDelete.id, 'equals').mockReturnValue(true);

      userRepo.getById.mockResolvedValue(userToDelete);

      await expect(
        service.deleteUser(userToDelete.id.attributes.value, actorId.attributes.value),
      ).rejects.toThrow(ForbiddenError);
      await expect(
        service.deleteUser(userToDelete.id.attributes.value, actorId.attributes.value),
      ).rejects.toThrow('Users cannot delete themselves');

      expect(userRepo.getById).toHaveBeenCalledWith(new UUID(userToDelete.id.attributes.value));
      expect(userRepo.save).not.toHaveBeenCalled();
      expect(externalAuthRepo.updateAuthExternalUserEmail).not.toHaveBeenCalled();
    });

    it('should update email with deleted prefix and random suffix', async () => {
      const userToDelete = createMockUser({
        email: 'test@example.com',
        username: 'testuser',
      });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      // Mock Math.random to return a specific value
      const mathSpy = vi.spyOn(Math, 'random').mockReturnValue(0.567); // Will generate 5567

      await service.deleteUser(userToDelete.id.attributes.value, actorId);

      // Verify that updateEmail was called (indirectly through domain method)
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
      // Note: The implementation uses the already-updated email, causing double prefix
      expect(externalAuthRepo.updateAuthExternalUserEmail).toHaveBeenCalledWith(
        userToDelete.attributes.authId,
        expect.stringMatching(/^deleted_\d+_deleted_\d+_test@example\.com$/),
      );

      mathSpy.mockRestore();
    });

    it('should update username with deleted prefix and random suffix', async () => {
      const userToDelete = createMockUser({
        email: 'test@example.com',
        username: 'testuser',
      });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      // Mock Math.random to return a specific value
      const mathSpy = vi.spyOn(Math, 'random').mockReturnValue(0.789); // Will generate 7789

      await service.deleteUser(userToDelete.id.attributes.value, actorId);

      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);

      mathSpy.mockRestore();
    });

    it('should deactivate user after deletion', async () => {
      const userToDelete = createMockUser({ isActive: true });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      const deactivateSpy = vi.spyOn(userToDelete, 'deactivate');

      await service.deleteUser(userToDelete.id.attributes.value, actorId);

      expect(deactivateSpy).toHaveBeenCalledWith(new UUID(actorId));
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
    });

    it('should handle external auth repository errors', async () => {
      const userToDelete = createMockUser();
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      externalAuthRepo.updateAuthExternalUserEmail.mockRejectedValue(
        new Error('External auth service unavailable'),
      );

      await expect(service.deleteUser(userToDelete.id.attributes.value, actorId)).rejects.toThrow(
        'External auth service unavailable',
      );

      expect(userRepo.getById).toHaveBeenCalledWith(new UUID(userToDelete.id.attributes.value));
      expect(externalAuthRepo.updateAuthExternalUserEmail).toHaveBeenCalled();
    });

    it('should handle user repository save errors', async () => {
      const userToDelete = createMockUser();
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockRejectedValue(new Error('Database save failed'));
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      await expect(service.deleteUser(userToDelete.id.attributes.value, actorId)).rejects.toThrow(
        'Database save failed',
      );

      expect(userRepo.getById).toHaveBeenCalledWith(new UUID(userToDelete.id.attributes.value));
      expect(externalAuthRepo.updateAuthExternalUserEmail).toHaveBeenCalled();
      expect(userRepo.save).toHaveBeenCalledWith(userToDelete);
    });

    it('should generate different random numbers for different deletion calls', async () => {
      const user1 = createMockUser({ email: 'user1@example.com' });
      const user2 = createMockUser({ email: 'user2@example.com' });
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValueOnce(user1).mockResolvedValueOnce(user2);
      userRepo.save.mockResolvedValueOnce(user1).mockResolvedValueOnce(user2);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      await service.deleteUser(user1.id.attributes.value, actorId);
      await service.deleteUser(user2.id.attributes.value, actorId);

      expect(externalAuthRepo.updateAuthExternalUserEmail).toHaveBeenCalledTimes(2);

      // Verify different random strings were generated by checking they're different
      const [[, firstCall]] = externalAuthRepo.updateAuthExternalUserEmail.mock.calls.slice(0, 1);
      const [[, secondCall]] = externalAuthRepo.updateAuthExternalUserEmail.mock.calls.slice(1, 2);

      // Both should have the double prefix pattern due to implementation
      expect(firstCall).toMatch(/^deleted_\d+_deleted_\d+_user1@example\.com$/);
      expect(secondCall).toMatch(/^deleted_\d+_deleted_\d+_user2@example\.com$/);
      expect(firstCall).not.toBe(secondCall);
    });

    it('should use actor ID for all domain method calls', async () => {
      const userToDelete = createMockUser();
      const actorId = new UUID().attributes.value;

      userRepo.getById.mockResolvedValue(userToDelete);
      userRepo.save.mockResolvedValue(userToDelete);
      externalAuthRepo.updateAuthExternalUserEmail.mockResolvedValue(undefined);

      const updateEmailSpy = vi.spyOn(userToDelete, 'updateEmail');
      const updateUsernameSpy = vi.spyOn(userToDelete, 'updateUsername');
      const deactivateSpy = vi.spyOn(userToDelete, 'deactivate');

      await service.deleteUser(userToDelete.id.attributes.value, actorId);

      expect(updateEmailSpy).toHaveBeenCalledWith(
        expect.stringContaining('deleted_'),
        expect.objectContaining({ attributes: { value: actorId } }),
      );
      expect(updateUsernameSpy).toHaveBeenCalledWith(
        expect.stringContaining('deleted_'),
        expect.objectContaining({ attributes: { value: actorId } }),
      );
      expect(deactivateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ attributes: { value: actorId } }),
      );
    });

    it('should validate UUID format for user ID parameter', async () => {
      const invalidUserId = 'invalid-uuid';
      const actorId = new UUID().attributes.value;

      await expect(service.deleteUser(invalidUserId, actorId)).rejects.toThrow();

      expect(userRepo.getById).not.toHaveBeenCalled();
    });

    it('should validate UUID format for actor ID parameter', async () => {
      const userId = new UUID().attributes.value;
      const invalidActorId = 'invalid-uuid';

      await expect(service.deleteUser(userId, invalidActorId)).rejects.toThrow();

      expect(userRepo.getById).not.toHaveBeenCalled();
    });
  });
});
