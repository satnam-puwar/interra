import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { Role, Group } from '@domain/entities';
import type { IUserRepository, IGroupRepository, IEmailService } from '@domain/interfaces';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type {
  UserListQuery,
  UserListResponse,
  UserListItem,
  CreateUserPayload
} from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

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
    ...overrides
  };

  return new User(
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

function createMockRole(overrides = {}): Role {
  return new Role({
    name: 'Admin',
    description: 'Administrator role',
    moduleId: new UUID(),
    isActive: true,
    ...overrides
  }, {
    id: new UUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: new UUID(),
    updatedBy: new UUID()
  });
}

function createMockGroup(overrides = {}): Group {
  return new Group({
    name: 'Admins',
    description: 'Administrator group',
    tenantId: new UUID(),
    isActive: true,
    ...overrides
  }, {
    id: new UUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: new UUID(),
    updatedBy: new UUID()
  });
}

function createMockUserListItem(overrides: Partial<UserListItem> = {}): UserListItem {
  return {
    id: new UUID().attributes.value,
    username: 'johndoe',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    phoneNumber: '+1234567890',
    status: 'active',
    isActive: true,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    roles: [
      {
        id: new UUID().attributes.value,
        name: 'Admin',
        description: 'Administrator role',
        source: 'direct'
      }
    ],
    groups: [
      {
        id: new UUID().attributes.value,
        name: 'Admins',
        description: 'Administrator group'
      }
    ],
    ...overrides
  };
}

function createMockUserListResponse(
  users: UserListItem[] = [createMockUserListItem()],
  pagination = {
    total: 1,
    page: 1,
    limit: 20,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false
  }
): UserListResponse {
  return { users, pagination };
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUserList: vi.fn()
  };
}

function mockRoleRepo(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn()
  };
}

function mockGroupRepo(): MockedObject<IGroupRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    getAllByTenantId: vi.fn()
  };
}

// Add email service mock
function mockEmailService(): MockedObject<IEmailService> {
  return {
    sendEmail: vi.fn().mockResolvedValue(true),
    getTemplateString: vi.fn().mockResolvedValue(true),
  };
}

describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let roleRepo: MockedObject<IRoleRepository>;
  let groupRepo: MockedObject<IGroupRepository>;
  let emailService: MockedObject<IEmailService>; // Add type annotation
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    roleRepo = mockRoleRepo();
    groupRepo = mockGroupRepo();
    emailService = mockEmailService(); // Initialize mock
    service = new UserService(userRepo, roleRepo, groupRepo, emailService);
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
      groupIds: [new UUID().attributes.value]
    };

    it('should create user with roles and groups successfully', async () => {
      const mockRole = createMockRole();
      const mockGroup = createMockGroup();
      const mockUser = createMockUser();

      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(mockGroup);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(validPayload);

      expect(result).toBe(mockUser);
      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.groupIds![0]));
      expect(userRepo.save).toHaveBeenCalledOnce();

      // Verify email was sent
      expect(emailService.sendEmail).toHaveBeenCalledWith({
        to: validPayload.email,
        subject: "Staff Registeration Success",
        templateName: "staff-registered"
      });
    });

    it('should throw NotFoundError when role not found', async () => {
      roleRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload))
        .rejects
        .toThrow(NotFoundError);

      expect(roleRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.roleIds![0]));
      expect(userRepo.save).not.toHaveBeenCalled();

      // Verify email was NOT sent
      expect(emailService.sendEmail).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when group not found', async () => {
      const mockRole = createMockRole();
      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById.mockResolvedValue(null);

      await expect(service.createUser(validPayload))
        .rejects
        .toThrow(NotFoundError);

      expect(groupRepo.getById).toHaveBeenCalledWith(new UUID(validPayload.groupIds![0]));
      expect(userRepo.save).not.toHaveBeenCalled();
      expect(emailService.sendEmail).not.toHaveBeenCalled();
    });

    it('should handle multiple roles and groups', async () => {
      const payloadWithMultiple = {
        ...validPayload,
        roleIds: [new UUID().attributes.value, new UUID().attributes.value],
        groupIds: [new UUID().attributes.value, new UUID().attributes.value]
      };

      const mockRole1 = createMockRole({ name: 'Admin' });
      const mockRole2 = createMockRole({ name: 'User' });
      const mockGroup1 = createMockGroup({ name: 'Admins' });
      const mockGroup2 = createMockGroup({ name: 'Users' });
      const mockUser = createMockUser();

      roleRepo.getById
        .mockResolvedValueOnce(mockRole1)
        .mockResolvedValueOnce(mockRole2);
      groupRepo.getById
        .mockResolvedValueOnce(mockGroup1)
        .mockResolvedValueOnce(mockGroup2);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithMultiple);

      expect(result).toBe(mockUser);
      expect(roleRepo.getById).toHaveBeenCalledTimes(2);
      expect(groupRepo.getById).toHaveBeenCalledTimes(2);

      // Verify email was sent
      expect(emailService.sendEmail).toHaveBeenCalledWith({
        to: payloadWithMultiple.email,
        subject: "Staff Registeration Success",
        templateName: "staff-registered"
      });
    });

    it('should handle empty role and group arrays', async () => {
      const payloadWithEmpty = {
        ...validPayload,
        roleIds: [],
        groupIds: []
      };
      const mockUser = createMockUser();

      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.createUser(payloadWithEmpty);

      expect(result).toBe(mockUser);
      expect(roleRepo.getById).not.toHaveBeenCalled();
      expect(groupRepo.getById).not.toHaveBeenCalled();

      // Verify email was sent
      expect(emailService.sendEmail).toHaveBeenCalledWith({
        to: payloadWithEmpty.email,
        subject: "Staff Registeration Success",
        templateName: "staff-registered"
      });
    });

    it('should include missing role IDs in error message', async () => {
      const payloadWithMultipleRoles = {
        ...validPayload,
        roleIds: [new UUID().attributes.value, new UUID().attributes.value]
      };

      roleRepo.getById
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleRoles))
        .rejects
        .toThrow(`Roles not found: ${payloadWithMultipleRoles.roleIds.join(', ')}`);

      expect(emailService.sendEmail).not.toHaveBeenCalled();
    });

    it('should include missing group IDs in error message', async () => {
      const mockRole = createMockRole();
      const payloadWithMultipleGroups = {
        ...validPayload,
        groupIds: [new UUID().attributes.value, new UUID().attributes.value]
      };

      roleRepo.getById.mockResolvedValue(mockRole);
      groupRepo.getById
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      await expect(service.createUser(payloadWithMultipleGroups))
        .rejects
        .toThrow(`Groups not found: ${payloadWithMultipleGroups.groupIds.join(', ')}`);

      expect(emailService.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('getUserList', () => {
    const tenantId = new UUID().attributes.value;

    it('should return user list with default parameters', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = { tenantId };
      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should validate and adjust pagination parameters', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 0, limit: 0 }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(query.pagination?.page).toBe(1);
      expect(query.pagination?.limit).toBe(20);
    });

    it('should limit maximum page size', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 1, limit: 150 }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(query.pagination?.limit).toBe(100);
    });

    it('should handle filtering parameters', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        filters: {
          status: ['active', 'disabled'],
          roleIds: [new UUID().attributes.value],
          groupIds: [new UUID().attributes.value],
          search: 'john'
        }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should handle sorting parameters', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        sort: { field: 'lastName', direction: 'desc' }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should validate role IDs format', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: ['invalid-uuid'] }
      };

      await expect(service.getUserList(query))
        .rejects
        .toThrow('Invalid role IDs: invalid-uuid');

      expect(userRepo.getUserList).not.toHaveBeenCalled();
    });

    it('should validate group IDs format', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { groupIds: ['invalid-uuid'] }
      };

      await expect(service.getUserList(query))
        .rejects
        .toThrow('Invalid group IDs: invalid-uuid');

      expect(userRepo.getUserList).not.toHaveBeenCalled();
    });

    it('should handle multiple invalid UUIDs', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: ['invalid-uuid-1', 'invalid-uuid-2'] }
      };

      await expect(service.getUserList(query))
        .rejects
        .toThrow('Invalid role IDs: invalid-uuid-1, invalid-uuid-2');
    });

    it('should pass valid UUIDs through validation', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const validRoleId = new UUID().attributes.value;
      const validGroupId = new UUID().attributes.value;

      const query: UserListQuery = {
        tenantId,
        filters: {
          roleIds: [validRoleId],
          groupIds: [validGroupId]
        }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should handle empty filter arrays', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        filters: {
          roleIds: [],
          groupIds: []
        }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should handle repository errors', async () => {
      userRepo.getUserList.mockRejectedValue(new Error('Database connection failed'));

      const query: UserListQuery = { tenantId };

      await expect(service.getUserList(query))
        .rejects
        .toThrow('Database connection failed');
    });

    it('should return empty list when no users found', async () => {
      const mockResponse = createMockUserListResponse(
        [],
        { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrevious: false }
      );
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = { tenantId };
      const result = await service.getUserList(query);

      expect(result.users).toEqual([]);
      expect(result.pagination.total).toBe(0);
    });

    it('should handle complex query with all parameters', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId,
        pagination: { page: 2, limit: 10 },
        sort: { field: 'username', direction: 'asc' },
        filters: {
          status: ['active'],
          roleIds: [new UUID().attributes.value],
          groupIds: [new UUID().attributes.value],
          search: 'doe'
        }
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
      expect(userRepo.getUserList).toHaveBeenCalledWith(query);
    });

    it('should preserve original query object', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const originalQuery: UserListQuery = {
        tenantId,
        pagination: { page: 5, limit: 50 }
      };

      // Make a copy to compare later
      const expectedQuery = { ...originalQuery };

      await service.getUserList(originalQuery);

      expect(originalQuery).toEqual(expectedQuery);
    });

    it('should handle undefined pagination gracefully', async () => {
      const mockResponse = createMockUserListResponse();
      userRepo.getUserList.mockResolvedValue(mockResponse);

      const query: UserListQuery = {
        tenantId
        // pagination is omitted, which is allowed
      };

      const result = await service.getUserList(query);

      expect(result).toBe(mockResponse);
    });
  });
});