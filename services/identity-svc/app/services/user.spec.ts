import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const attributes = {
    authId: new UUID(),
    tenantId: new UUID(),
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    isActive: true,
    createdBy: 'system',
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

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
  };
}

describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    service = new UserService(userRepo);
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
});