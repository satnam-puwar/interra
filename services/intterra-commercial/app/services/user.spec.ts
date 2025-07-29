import { describe, it, beforeEach, expect, vi, type Mock } from 'vitest';
import { UserService } from './user';
import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { CreateUserPayloadData } from '@app/dtos';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';

function createMockUser(overrides: Partial<User['attributes']> = {}): User {
  const attributes = {
    authId: 'auth123',
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    mfaName: null,
    mfaEnable: false,
    isSystemApplicationUser: false,
    isActive: true,
    createdBy: 'system',
    ...overrides
  };

  return new User(
    attributes,
    new UUID(),
    new Date('2024-01-01T00:00:00.000Z'),
    new Date('2024-01-01T00:00:00.000Z')
  );
}

interface MockedUserRepo extends IUserRepository {
  add: Mock;
  getById: Mock;
  getByAuthId: Mock;
  getByEmail: Mock;
  getByUserName: Mock;
  updateById: Mock;
  userRoleAssign: Mock;
  userTenantAssign: Mock;
}

interface MockedAuthRepo extends ExternalAuthRepository {
  createAuthExternalUser: Mock;
  getAuthUrl: Mock;
  exchangeCodeForTokens: Mock;
  decodeIdToken: Mock;
}

function mockUserRepo(): MockedUserRepo {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUserName: vi.fn(),
    updateById: vi.fn(),
    userRoleAssign: vi.fn(),
    userTenantAssign: vi.fn(),
  } as MockedUserRepo;
}

function mockExternalAuthRepo(): MockedAuthRepo {
  return {
    createAuthExternalUser: vi.fn(),
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
  } as MockedAuthRepo;
}

describe('UserService', () => {
  let userRepo: MockedUserRepo;
  let externalAuthRepo: MockedAuthRepo;
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    externalAuthRepo = mockExternalAuthRepo();
    service = new UserService(userRepo, externalAuthRepo);
  });

  describe('getUserById', () => {
    it('returns user if found', async () => {
      const user = createMockUser();
      userRepo.getById.mockResolvedValue(user);
      const result = await service.getUserById(user.id.attributes.value);
      expect(result).toBe(user);
      expect(userRepo.getById).toHaveBeenCalledWith(user.id.attributes.value);
    });

    it('returns null if user not found', async () => {
      userRepo.getById.mockResolvedValue(null);
      const result = await service.getUserById('non-existent-id');
      expect(result).toBeNull();
    });
  });

  describe('getUserByEmail', () => {
    it('returns user if found by email', async () => {
      const user = createMockUser();
      userRepo.getByEmail.mockResolvedValue(user);
      const result = await service.getUserByEmail(user.email);
      expect(result).toBe(user);
      expect(userRepo.getByEmail).toHaveBeenCalledWith(user.email);
    });

    it('returns null if user not found by email', async () => {
      userRepo.getByEmail.mockResolvedValue(null);
      const result = await service.getUserByEmail('nonexistent@example.com');
      expect(result).toBeNull();
    });
  });

  describe('createUserWithRolesAndGroups', () => {
    it('creates user with roles and tenant assignment', async () => {
      const user = createMockUser();
      const payload: CreateUserPayloadData = {
        email: 'new@example.com',
        username: 'newuser',
        firstName: 'New',
        lastName: 'User',
        password: 'password123',
        tenantId: new UUID(),
        createdBy: 'admin',
        roleIds: ['role1', 'role2'],
        authId: ''
      };

      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUserName.mockResolvedValue(null);
      externalAuthRepo.createAuthExternalUser.mockResolvedValue({
        authId: 'auth123',
        email: payload.email
      });
      userRepo.add.mockResolvedValue(user);
      userRepo.userTenantAssign.mockResolvedValue(undefined);
      userRepo.userRoleAssign.mockResolvedValue(undefined);

      const result = await service.createUserWithRolesAndGroups(payload);

      expect(result).toBe(user);
      expect(userRepo.add).toHaveBeenCalledTimes(1);
      expect(userRepo.userTenantAssign).toHaveBeenCalledTimes(1);
      expect(userRepo.userRoleAssign).toHaveBeenCalledTimes(2);
    });

    it('throws error if email already exists', async () => {
      const existingUser = createMockUser();
      userRepo.getByEmail.mockResolvedValue(existingUser);

      const payload: CreateUserPayloadData = {
        email: existingUser.email,
        username: 'newuser',
        password: 'password123',
        tenantId: new UUID(),
        createdBy: 'admin',
        authId: ''
      };

      await expect(service.createUserWithRolesAndGroups(payload))
        .rejects
        .toThrow('Email already exists');
    });

    it('throws error if username already exists', async () => {
      const existingUser = createMockUser();
      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.getByUserName.mockResolvedValue(existingUser);

      const payload: CreateUserPayloadData = {
        email: 'new@example.com',
        username: existingUser.username,
        password: 'password123',
        tenantId: new UUID(),
        createdBy: 'admin',
        authId: ''
      };

      await expect(service.createUserWithRolesAndGroups(payload))
        .rejects
        .toThrow('Username already exists');
    });
  });

  describe('activateUser', () => {
    it('activates an inactive user', async () => {
      const inactiveUser = createMockUser({ isActive: false });
      const activatedUser = createMockUser({ isActive: true });

      userRepo.getById.mockResolvedValue(inactiveUser);
      userRepo.updateById.mockResolvedValue(activatedUser);

      const result = await service.activateUser(inactiveUser.id.attributes.value);

      expect(result.isActive).toBe(true);
      expect(userRepo.updateById).toHaveBeenCalledWith(
        inactiveUser.id.attributes.value,
        { isActive: true }
      );
    });

    it('throws error when activating non-existent user', async () => {
      userRepo.getById.mockResolvedValue(null);

      await expect(service.activateUser('non-existent-id'))
        .rejects
        .toThrow('UserId not found');
    });
  });

  describe('deactivateUser', () => {
    it('deactivates an active user', async () => {
      const activeUser = createMockUser({ isActive: true });
      const deactivatedUser = createMockUser({ isActive: false });

      userRepo.getById.mockResolvedValue(activeUser);
      userRepo.updateById.mockResolvedValue(deactivatedUser);

      const result = await service.deactivateUser(activeUser.id.attributes.value);

      expect(result.isActive).toBe(false);
      expect(userRepo.updateById).toHaveBeenCalledWith(
        activeUser.id.attributes.value,
        { isActive: false }
      );
    });

    it('throws error when deactivating non-existent user', async () => {
      userRepo.getById.mockResolvedValue(null);

      await expect(service.deactivateUser('non-existent-id'))
        .rejects
        .toThrow('UserId not found');
    });
  });
});