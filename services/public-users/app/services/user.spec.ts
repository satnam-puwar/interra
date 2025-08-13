import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { UserService } from './user';
import type { User } from '@domain/entities';
import type { UserRepository, CreateUserPayload, LoginPayload, Tokens, TokenStore } from '@domain/interfaces';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';

// Mock bcrypt
vi.mock('bcryptjs', () => {
  return {
    hash: vi.fn().mockResolvedValue('hashed-password'),
    compare: vi.fn(),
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

function mockUserRepo(): MockedObject<UserRepository> {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByEmail: vi.fn(),
    update: vi.fn(),
    save: vi.fn(), // ✅ Required for registerUser
  };
}

function mockTokenStore(): MockedObject<TokenStore> {
  return {
    storeAccessToken: vi.fn(),
    storeRefreshToken: vi.fn(),
    getRefreshTokenUser: vi.fn(),
    revokeRefreshToken: vi.fn(),
    revokeAccessToken: vi.fn(),
  };
}

describe('UserService', () => {
  let userRepo: MockedObject<UserRepository>;
  let tokenStore: MockedObject<TokenStore>;
  let service: UserService;

  beforeEach(() => {
    userRepo = mockUserRepo();
    tokenStore = mockTokenStore();
    service = new UserService(userRepo, tokenStore);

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
      (bcrypt.compare as any).mockResolvedValue(true);
      vi.spyOn(service, 'generateTokens').mockResolvedValue(mockTokens);

      const result = await service.loginUser(loginPayload);

      expect(result.user).toEqual(mockUser);
      expect(result.accessToken).toBe(mockTokens.accessToken);
      expect(result.refreshToken).toBe(mockTokens.refreshToken);
      expect(mockUser.updateLastLogin).toHaveBeenCalled();
      expect(userRepo.save).toHaveBeenCalledWith(mockUser);
      expect(tokenStore.storeAccessToken).toHaveBeenCalledWith(
        mockTokens.accessToken,
        mockUser.email,
        60 * 15
      );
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
      (bcrypt.compare as any).mockResolvedValue(false);

      await expect(service.loginUser(loginPayload)).rejects.toThrow(UnauthorizedError);
    });
  });
});
