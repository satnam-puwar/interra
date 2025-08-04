import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UserService } from './user';
import type {
  UserRepository,
  CreateUserPayload,
  LoginPayload,
} from '@domain/interfaces';
import { createMockUser } from '../../tests/mocks/user-mock';
import { createMockAuthResponse } from '../../tests/mocks/test-mock';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';

describe('UserService', () => {
  let userRepo: ReturnType<typeof mockUserRepo>;
  let authService: ReturnType<typeof mockAuthService>;
  let service: UserService;

  function mockUserRepo(): UserRepository {
    return {
      add: vi.fn(),
      getByEmail: vi.fn(),
      updateById: vi.fn(),
    } as unknown as UserRepository;
  }

  beforeEach(() => {
    userRepo = mockUserRepo();
    service = new UserService(userRepo);
  });

  describe('registerUser', () => {
    it('should register user successfully', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      const user = createMockUser();

      (userRepo.getByEmail as any).mockResolvedValue(null);
      (userRepo.add as any).mockResolvedValue(user);

      // Act
      const result = await service.registerUser(payload);

      // Assert
      expect(result).toEqual({
        user,
        requiresVerification: true,
      });
      expect(userRepo.add).toHaveBeenCalledWith({
        email: payload.email.toLowerCase(),
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        lastLoginAt: null,
      });
    });

    it('should throw error for invalid email', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'invalid-email',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'

      };

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should throw error for existing user', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'existing@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      const existingUser = createMockUser({ email: payload.email });
      (userRepo.getByEmail as any).mockResolvedValue(existingUser);

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should handle registration failure', async () => {
      // Arrange
      const payload: CreateUserPayload = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        userName: 'john_1',
        address: "delhi",
        gender: 'Male',
        agencies: '123'
      };

      (userRepo.getByEmail as any).mockResolvedValue(null);

      // Act & Assert
      await expect(service.registerUser(payload))
        .rejects.toThrow(ValidationError);
    });
  });

  describe('loginUser', () => {
    it('should login user successfully', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const user = createMockUser();
      const response = createMockAuthResponse();
      (userRepo.updateById as any).mockResolvedValue(user);

      // Act
      const result = await service.loginUser(payload);
    });

    it('should throw error for user not found in local DB', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const response = createMockAuthResponse();


      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(NotFoundError);
    });

    it('should throw error for inactive user', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const user = createMockUser({ isActive: false });
      const response = createMockAuthResponse();

      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(UnauthorizedError);
    });

    it('should handle email verification error', async () => {
      // Arrange
      const payload: LoginPayload = {
        email: 'test@example.com',
        password: 'Password123!',
      };


      // Act & Assert
      await expect(service.loginUser(payload))
        .rejects.toThrow(UnauthorizedError);
    });
  });


});