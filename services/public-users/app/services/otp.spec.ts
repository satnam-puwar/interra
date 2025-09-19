import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { OtpService } from './otp';
import type {
  VerifyOtpPayload,
  GenerateOtpPayload,
  OtpRepository,
  IEmailService,
  IUserRepository,
  Tokens,
  TokenStore,
} from '@domain/interfaces';
import type { User } from '@domain/entities/user';
import { ValidationError, NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';

// Mocks
vi.mock('crypto');
vi.mock('jsonwebtoken', async importOriginal => {
  const actual = (await importOriginal()) as Record<string, any>;
  return {
    ...actual,
    sign: vi.fn().mockReturnValue('mock-token'),
  };
});

// Mock data
const mockJWTValue = 'mock-token';
const mockUser: User = {
  id: new UUID('550e8400-e29b-41d4-a716-446655440000'),
  email: 'test@example.com',
  attributes: {
    providerId: 'test-provider',
    password: 'hashed',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    isActive: true,
    lastLoginAt: null,
    picture: null,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
  updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
  // Add getter methods to match User entity
  get password() {
    return this.attributes.password;
  },
  get fullName() {
    return `${this.attributes.firstName} ${this.attributes.lastName}`;
  },
  get firstName() {
    return this.attributes.firstName;
  },
  get lastName() {
    return this.attributes.lastName;
  },
  get isActive() {
    return this.attributes.isActive;
  },
  isProfileComplete: () => true,
  updateLastLogin: vi.fn(),
  activate: vi.fn(),
  deactivate: vi.fn(),
  updateProfile: vi.fn(),
} as any;

const mockOtpRecord = {
  id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
  attributes: {
    email: 'test@example.com',
    otpCode: '123456',
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    isUsed: false,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
  updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
  // Add domain methods
  isValid: (): boolean => true,
  isExpired: (): boolean => false,
  markAsUsed: vi.fn(),
} as any;

const mockTokens: Tokens = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
};

// Mock dependencies
function mockDependencies(): {
  otpRepo: MockedObject<OtpRepository>;
  emailService: MockedObject<IEmailService>;
  userRepo: MockedObject<IUserRepository>;
  tokenStore: MockedObject<TokenStore>;
} {
  return {
    otpRepo: {
      save: vi.fn(),
      findByEmailAndCode: vi.fn(),
      findActiveOtpsByEmail: vi.fn(),
    } as MockedObject<OtpRepository>,
    emailService: {
      sendEmail: vi.fn(),
    } as MockedObject<IEmailService>,
    userRepo: {
      getByEmail: vi.fn(),
    } as MockedObject<IUserRepository>,
    tokenStore: {
      storeAccessToken: vi.fn(),
      storeRefreshToken: vi.fn(),
      getAccessTokenUserId: vi.fn(),
      getRefreshTokenUserId: vi.fn(),
      revokeRefreshToken: vi.fn(),
      revokeAccessToken: vi.fn(),
    } as MockedObject<TokenStore>,
  };
}

describe('OtpService', () => {
  let dependencies: ReturnType<typeof mockDependencies>;
  let service: OtpService;

  beforeEach(() => {
    dependencies = mockDependencies();
    process.env['JWT-SECRET'] = 'test-secret';
    process.env['JWT-EXPIRES-IN'] = '15m';
    process.env['REFRESH-EXPIRES-IN'] = '7d';
    service = new OtpService(
      dependencies.otpRepo,
      dependencies.emailService,
      dependencies.userRepo,
      dependencies.tokenStore,
    );

    vi.clearAllMocks();
  });

  describe('generateAndSendOtp', () => {
    it('should generate and send OTP successfully', async () => {
      const payload: GenerateOtpPayload = { email: 'test@example.com' };
      vi.mocked(crypto.randomInt).mockReturnValue(123456 as never);
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([]);

      await service.generateAndSendOtp(payload);

      expect(crypto.randomInt).toHaveBeenCalledWith(100000, 999999);
      expect(dependencies.otpRepo.save).toHaveBeenCalled();
      expect(dependencies.emailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: payload.email,
          subject: expect.stringContaining('OTP'),
          html: expect.stringContaining('123456'),
        }),
      );
    });

    it('should invalidate existing OTPs before generating new one', async () => {
      const oldOtp = {
        id: 'old-otp',
        email: 'test@example.com',
        otpCode: '654321',
        expiresAt: new Date(),
        isUsed: false,
        isValid: () => true,
        isExpired: () => false,
        markAsUsed: vi.fn(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'system',
        updatedBy: 'system',
      } as any;
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([oldOtp]);

      await service.generateAndSendOtp({ email: 'test@example.com' });

      expect(oldOtp.markAsUsed).toHaveBeenCalled();
      expect(dependencies.otpRepo.save).toHaveBeenCalledTimes(2);
    });

    it('should handle email service failure', async () => {
      dependencies.emailService.sendEmail.mockRejectedValue(new Error('Email failed'));
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([]);

      await expect(service.generateAndSendOtp({ email: 'test@example.com' })).rejects.toThrow(
        'Email failed',
      );
    });
  });

  describe('verifyOtp', () => {
    const validPayload: VerifyOtpPayload = {
      email: 'test@example.com',
      otpCode: '123456',
    };

    beforeEach(() => {
      dependencies.userRepo.getByEmail.mockResolvedValue(mockUser);
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(mockOtpRecord);
      vi.spyOn(service, 'generateTokens').mockResolvedValue(mockTokens);
    });

    it('should verify valid OTP and return tokens', async () => {
      const result = await service.verifyOtp(validPayload);

      expect(result).toEqual({
        accessToken: mockTokens.accessToken,
        refreshToken: mockTokens.refreshToken,
        isValid: true,
      });
      expect(mockOtpRecord.markAsUsed).toHaveBeenCalled();
      expect(dependencies.otpRepo.save).toHaveBeenCalledWith(mockOtpRecord);
      expect(dependencies.tokenStore.storeAccessToken).toHaveBeenCalledWith(
        mockTokens.accessToken,
        mockUser.id.attributes.value,
        60 * 15,
      );
    });

    it('should return isValid false if OTP is invalid', async () => {
      const invalidOtp = {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        attributes: {
          email: 'test@example.com',
          otpCode: '000000',
          expiresAt: new Date(),
          isUsed: false,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440001'),
        isValid: () => false,
        isExpired: () => false,
        markAsUsed: vi.fn(),
      } as any;
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(invalidOtp);

      const result = await service.verifyOtp(validPayload);
      expect(result).toEqual({ accessToken: '', refreshToken: '', isValid: false });
    });

    it('should throw ValidationError for missing email or OTP', async () => {
      await expect(service.verifyOtp({ ...validPayload, email: '' })).rejects.toThrow(
        ValidationError,
      );

      await expect(service.verifyOtp({ ...validPayload, otpCode: '' })).rejects.toThrow(
        ValidationError,
      );
    });

    it('should throw NotFoundError for non-existent user', async () => {
      dependencies.userRepo.getByEmail.mockResolvedValue(null);

      await expect(service.verifyOtp(validPayload)).rejects.toThrow(NotFoundError);
    });

    it('should handle token generation failure', async () => {
      vi.spyOn(service, 'generateTokens').mockRejectedValue(new Error('Token generation failed'));

      await expect(service.verifyOtp(validPayload)).rejects.toThrow('Token generation failed');
    });
  });

  describe('generateTokens', () => {
    it('should generate valid tokens', async () => {
      const result = await service.generateTokens(mockUser);

      expect(result).toEqual({
        accessToken: mockJWTValue,
        refreshToken: mockJWTValue,
      });

      // Verify Redis was called to store refresh token with calculated TTL
      expect(dependencies.tokenStore.storeRefreshToken).toHaveBeenCalledWith(
        mockJWTValue,
        mockUser.id.attributes.value,
        900, // Calculated TTL from JWT expiration (15 minutes = 900 seconds)
      );
    });

    it('should throw error for missing user id', async () => {
      // Avoid spreading a class instance; use Object.assign instead
      const userWithoutId = Object.assign({}, mockUser, { id: null });

      await expect(service.generateTokens(userWithoutId as unknown as User)).rejects.toThrow(
        'User ID is required',
      );
    });
  });
});
