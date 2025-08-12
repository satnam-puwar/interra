import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { OtpService } from './otp';
import type {
  VerifyOtpPayload,
  GenerateOtpPayload,
  OtpRepository,
  IEmailService,
  UserRepository,
  Tokens
} from '@domain/interfaces';
import type { User } from '@domain/entities/user';
import { ValidationError, NotFoundError } from '@intterra/errors';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { createClient } from 'redis';

// Mocks
vi.mock('crypto');
vi.mock('jsonwebtoken');
vi.mock('redis');

// Mock data
const mockUser: User = {
  id: '1',
  email: 'test@example.com',
  password: 'hashed',
  fullName: 'Test User',
  firstName: 'Test',
  lastName: 'User',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: 'system',
  updatedBy: 'system',
} as any;

const mockOtpRecord = {
  id: '1',
  email: 'test@example.com',
  otpCode: '123456',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  isUsed: false,
  isValid: (): boolean => true,
  isExpired: (): boolean => false,
  markAsUsed: vi.fn(),
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: 'system',
  updatedBy: 'system',
} as any;

const mockTokens: Tokens = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token'
};

// Mock dependencies
function mockDependencies(): {
  otpRepo: MockedObject<OtpRepository>;
  emailService: MockedObject<IEmailService>;
  userRepo: MockedObject<UserRepository>;
  redisClient: MockedObject<ReturnType<typeof createClient>>;
} {
  return {
    otpRepo: {
      save: vi.fn(),
      findByEmailAndCode: vi.fn(),
      findActiveOtpsByEmail: vi.fn()
    } as MockedObject<OtpRepository>,
    emailService: {
      sendEmail: vi.fn()
    } as MockedObject<IEmailService>,
    userRepo: {
      getByEmail: vi.fn()
    } as MockedObject<UserRepository>,
    redisClient: {
      connect: vi.fn(),
      on: vi.fn(),
      set: vi.fn()
    } as unknown as MockedObject<ReturnType<typeof createClient>>
  };
}


describe('OtpService', () => {
  let dependencies: ReturnType<typeof mockDependencies>;
  let service: OtpService;

  beforeEach(() => {
    dependencies = mockDependencies();
    service = new OtpService(
      dependencies.otpRepo,
      dependencies.emailService,
      dependencies.userRepo
    );

    (service as any).redisClient = dependencies.redisClient;

    process.env.JWT_SECRET = 'test-secret';
    process.env.JWT_EXPIRES_IN = '15m';
    process.env.REFRESH_EXPIRES_IN = '7d';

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
          html: expect.stringContaining('123456')
        })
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

      await expect(service.generateAndSendOtp({ email: 'test@example.com' }))
        .rejects.toThrow('Email failed');
    });
  });

  describe('verifyOtp', () => {
    const validPayload: VerifyOtpPayload = {
      email: 'test@example.com',
      otpCode: '123456'
    };

    beforeEach(() => {
      dependencies.userRepo.getByEmail.mockResolvedValue(mockUser);
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(mockOtpRecord);
      vi.spyOn(service, 'generateTokens').mockResolvedValue(mockTokens);
    });

    it('should verify valid OTP and return tokens', async () => {
      const result = await service.verifyOtp(validPayload);

      expect(result).toEqual({ accessToken: mockTokens.accessToken, isValid: true });
      expect(mockOtpRecord.markAsUsed).toHaveBeenCalled();
      expect(dependencies.otpRepo.save).toHaveBeenCalledWith(mockOtpRecord);
      expect(dependencies.redisClient.set).toHaveBeenCalledWith(
        `accessToken:${mockTokens.accessToken}`,
        mockUser.email,
        { EX: 60 * 15 }
      );
    });

    it('should return isValid false if OTP is invalid', async () => {
      const invalidOtp = {
        id: 'invalid-otp',
        email: 'test@example.com',
        otpCode: '000000',
        expiresAt: new Date(),
        isUsed: false,
        isValid: () => false,
        isExpired: () => false,
        markAsUsed: vi.fn(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'system',
        updatedBy: 'system',
      } as any;
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(invalidOtp);

      const result = await service.verifyOtp(validPayload);
      expect(result).toEqual({ accessToken: '', isValid: false });
    });

    it('should throw ValidationError for missing email or OTP', async () => {
      await expect(service.verifyOtp({ ...validPayload, email: '' }))
        .rejects.toThrow(ValidationError);

      await expect(service.verifyOtp({ ...validPayload, otpCode: '' }))
        .rejects.toThrow(ValidationError);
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
    beforeEach(() => {
      vi.mocked(jwt.sign).mockImplementation(() => 'mock-token');
    });

    it('should generate valid tokens', async () => {
      const result = await service.generateTokens(mockUser);

      expect(result).toEqual({
        accessToken: 'mock-token',
        refreshToken: 'mock-token'
      });

      expect(jwt.sign).toHaveBeenCalledTimes(2);
      expect(dependencies.redisClient.set).toHaveBeenCalledWith(
        `refreshToken:mock-token`,
        mockUser.email,
        { EX: 60 * 60 * 24 * 7 }
      );
    });

    it('should throw error for missing user id', async () => {
      // Avoid spreading a class instance; use Object.assign instead
      const userWithoutId = Object.assign({}, mockUser, { id: null });

      await expect(service.generateTokens(userWithoutId as unknown as User))
        .rejects.toThrow('User ID is required');
    });
  });

  describe('Redis initialization', () => {

    it('should initialize Redis connection', async () => {
      (dependencies.redisClient.on as unknown as vi.Mock)
        .mockImplementation((event: string, handler: (...args: any[]) => void) => {
          if (event === 'error') {
            handler(new Error('Redis error'));
          }
        });

      await (service as any).initializeRedis();

      expect(dependencies.redisClient.connect).toHaveBeenCalled();
      expect(dependencies.redisClient.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should handle Redis connection failure', async () => {
      (dependencies.redisClient.connect as unknown as vi.Mock).mockRejectedValue(new Error('Connection failed'));

      await expect((service as any).initializeRedis()).rejects.toThrow('Connection failed');
    });
  });
});
