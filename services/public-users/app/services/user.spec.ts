import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import * as bcrypt from 'bcryptjs';
import type { createClient } from 'redis';
import { UserService } from './user';
import type { User } from '@domain/entities';
import type { IUserRepository, CreateUserPayload, LoginPayload, Tokens } from '@domain/interfaces';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';

// Mock Redis client
vi.mock('redis', () => ({
  createClient: vi.fn(() => ({
    connect: vi.fn(),
    on: vi.fn(),
    set: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

// Mock bcrypt
vi.mock('bcryptjs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    hash: vi.fn().mockResolvedValue('hashed-password'),
    compare: vi.fn().mockResolvedValue(true),
  };
});

// Mock jwt
vi.mock('jsonwebtoken', () => ({
  sign: vi.fn(() => 'mock-token'),
  verify: vi.fn(),
}));

function createMockUser(overrides: Partial<User> = {}): User {
  const baseUser = {
    id: '1',
    providerId: '',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    password: '$2a$10$hashedpassword',
    isActive: true,
    lastLoginAt: null,
    picture: null,
    updateLastLogin: vi.fn(), // ✅ Domain method
    ...overrides,
  };
  return baseUser as User;
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByEmail: vi.fn(),
    update: vi.fn(),
    save: vi.fn(), // ✅ Required for registerUser
  };
}

describe('UserService', () => {
  let userRepo: MockedObject<IUserRepository>;
  let service: UserService;
  let redisClient: MockedObject<ReturnType<typeof createClient>>;

  beforeEach(() => {
    userRepo = mockUserRepo();
    service = new UserService(userRepo);
    redisClient = service.redisClient as MockedObject<ReturnType<typeof createClient>>;

    process.env.JWT_SECRET = 'test-secret';
    process.env.JWT_EXPIRES_IN = '15m';
    process.env.REFRESH_EXPIRES_IN = '7d';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('registerUser', () => {
    it('should register a new user with valid email', async () => {
      const payload: CreateUserPayload = { email: 'new@example.com' };
      const mockUser = createMockUser({ email: payload.email });

      userRepo.getByEmail.mockResolvedValue(null);
      userRepo.save.mockResolvedValue(mockUser);

      const result = await service.registerUser(payload);

      expect(result.user).toEqual(mockUser);
      expect(result.requiresVerification).toBe(true);
      expect(userRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        email: payload.email.toLowerCase(),
      }));
    });

    it('should return existing user if email already registered', async () => {
      const payload: CreateUserPayload = { email: 'existing@example.com' };
      const mockUser = createMockUser({ email: payload.email });

      userRepo.getByEmail.mockResolvedValue(mockUser);

      const result = await service.registerUser(payload);

      expect(result.user).toEqual(mockUser);
      expect(result.requiresVerification).toBe(false);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should throw ValidationError for invalid email format', async () => {
      const payload: CreateUserPayload = { email: 'invalid-email' };

      await expect(service.registerUser(payload)).rejects.toThrow(ValidationError);
    });
  });

  describe('loginUser', () => {
    const loginPayload: LoginPayload = {
      email: 'user@example.com',
      password: 'validPassword123!',
    };

    it('should login user with valid credentials', async () => {
      const mockUser = createMockUser({ email: loginPayload.email });
      const mockTokens: Tokens = {
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      };

      userRepo.getByEmail.mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true);
      vi.spyOn(service, 'generateTokens').mockResolvedValue(mockTokens);

      const result = await service.loginUser(loginPayload);

      expect(result.user).toEqual(mockUser);
      expect(result.accessToken).toBe(mockTokens.accessToken);
      expect(result.refreshToken).toBe(mockTokens.refreshToken);
      expect(mockUser.updateLastLogin).toHaveBeenCalled();
      expect(userRepo.save).toHaveBeenCalledWith(mockUser);
      expect(redisClient.set).toHaveBeenCalled();
    });

    it('should return false for invalid email format', () => {
      expect(UserService.isValidEmail('not-an-email')).toBe(false);
      expect(UserService.isValidEmail('test@com')).toBe(false);
      expect(UserService.isValidEmail('')).toBe(false);
    });

    it('should throw NotFoundError if user not found', async () => {
      userRepo.getByEmail.mockResolvedValue(null);

      await expect(service.loginUser(loginPayload)).rejects.toThrow(NotFoundError);
    });

    it('should throw UnauthorizedError for inactive account', async () => {
      const mockUser = createMockUser({ isActive: false });
      userRepo.getByEmail.mockResolvedValue(mockUser);

      await expect(service.loginUser(loginPayload)).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError for invalid password', async () => {
      const mockUser = createMockUser();
      userRepo.getByEmail.mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(false);

      await expect(service.loginUser(loginPayload)).rejects.toThrow(UnauthorizedError);
    });
  });
});
