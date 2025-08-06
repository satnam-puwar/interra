import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { OtpService } from './otp.service';
import type {
  VerifyOtpPayload,
  OtpRepository,
  IEmailService,
  UserRepository,
  Tokens,
  User
} from '@domain/interfaces';
import { ValidationError, NotFoundError } from '@intterra/errors';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { createClient } from 'redis';

// Mock dependencies
vi.mock('crypto');
vi.mock('jsonwebtoken');
vi.mock('redis');

// Mock data
const mockUser: User = {
  id: '1',
  email: 'test@example.com',
  // Add other required user properties
} as User;

const mockOtpRecord = {
  id: '1',
  email: 'test@example.com',
  otpCode: '123456',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes from now
  isUsed: false
};

const mockTokens: Tokens = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token'
};

// Mock repositories and services
function mockDependencies(): {
  otpRepo: MockedObject<OtpRepository>;
  emailService: MockedObject<IEmailService>;
  userRepo: MockedObject<UserRepository>;
  redisClient: MockedObject<ReturnType<typeof createClient>>;
} {
  return {
    otpRepo: {
      create: vi.fn(),
      findByEmailAndCode: vi.fn(),
      markAsUsed: vi.fn(),
    } as MockedObject<OtpRepository>,
    emailService: {
      sendEmail: vi.fn(),
    } as MockedObject<IEmailService>,
    userRepo: {
      getByEmail: vi.fn(),
    } as MockedObject<UserRepository>,
    redisClient: {
      connect: vi.fn(),
      on: vi.fn(),
      set: vi.fn(),
    } as MockedObject<ReturnType<typeof createClient>>,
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

    // Replace redisClient with mock
    service.redisClient = dependencies.redisClient;

    // Set default env vars for testing
    process.env.JWT_SECRET = 'test-secret';
    process.env.JWT_EXPIRES_IN = '15m';
    process.env.REFRESH_EXPIRES_IN = '7d';

    // Reset all mocks
    vi.clearAllMocks();
  });

  describe('generateAndSendOtp', () => {
    it('should generate and send OTP successfully', async () => {
      // Arrange
      const email = 'test@example.com';
      const mockOtp = '123456';
      vi.mocked(crypto.randomInt).mockReturnValue(123456 as never);

      // Act
      await service.generateAndSendOtp(email);

      // Assert
      expect(crypto.randomInt).toHaveBeenCalledWith(100000, 999999);
      expect(dependencies.otpRepo.create).toHaveBeenCalledWith({
        email,
        otpCode: mockOtp,
        expiresAt: expect.any(Date)
      });
      expect(dependencies.emailService.sendEmail).toHaveBeenCalledWith({
        to: email,
        subject: 'Your Intterra Registration OTP',
        html: expect.stringContaining(mockOtp)
      });
    });

    it('should handle email service failure', async () => {
      // Arrange
      const email = 'test@example.com';
      dependencies.emailService.sendEmail.mockRejectedValue(new Error('Email failed'));

      // Act & Assert
      await expect(service.generateAndSendOtp(email)).rejects.toThrow('Email failed');
      expect(dependencies.otpRepo.create).toHaveBeenCalled();
    });
  });

  describe('verifyOtp', () => {
    const validPayload: VerifyOtpPayload = {
      email: 'test@example.com',
      otp: '123456'
    };

    beforeEach(() => {
      dependencies.userRepo.getByEmail.mockResolvedValue(mockUser);
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(mockOtpRecord);
      vi.spyOn(service, 'generateTokens').mockResolvedValue(mockTokens);
    });

    it('should verify valid OTP and return tokens', async () => {
      // Act
      const result = await service.verifyOtp(validPayload);

      // Assert
      expect(result).toEqual({ accessToken: mockTokens.accessToken });
      expect(dependencies.userRepo.getByEmail).toHaveBeenCalledWith(validPayload.email.toLowerCase());
      expect(dependencies.otpRepo.findByEmailAndCode).toHaveBeenCalledWith(
        validPayload.email,
        validPayload.otp
      );
      expect(dependencies.otpRepo.markAsUsed).toHaveBeenCalledWith(mockOtpRecord.id);
      expect(dependencies.redisClient.set).toHaveBeenCalledWith(
        `accessToken:${mockTokens.accessToken}`,
        mockUser.email,
        { EX: 60 * 60 * 24 * 7 }
      );
    });

    it('should throw ValidationError for missing email or OTP', async () => {
      // Test missing email
      await expect(service.verifyOtp({ ...validPayload, email: '' }))
        .rejects.toThrow(ValidationError);

      // Test missing OTP
      await expect(service.verifyOtp({ ...validPayload, otp: '' }))
        .rejects.toThrow(ValidationError);
    });

    it('should throw NotFoundError for non-existent user', async () => {
      // Arrange
      dependencies.userRepo.getByEmail.mockResolvedValue(null);

      // Act & Assert
      await expect(service.verifyOtp(validPayload)).rejects.toThrow(NotFoundError);
    });

    it('should throw ValidationError for invalid OTP', async () => {
      // Arrange
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(null);

      // Act & Assert
      await expect(service.verifyOtp(validPayload)).rejects.toThrow(ValidationError);
    });

    it('should handle token generation failure', async () => {
      // Arrange
      vi.spyOn(service, 'generateTokens').mockRejectedValue(new Error('Token generation failed'));

      // Act & Assert
      await expect(service.verifyOtp(validPayload)).rejects.toThrow('Token generation failed');
    });
  });

  describe('generateTokens', () => {
    beforeEach(() => {
      vi.mocked(jwt.sign).mockImplementation(() => 'mock-token');
    });

    it('should generate valid tokens', async () => {
      // Act
      const result = await service.generateTokens(mockUser);

      // Assert
      expect(result).toEqual({
        accessToken: 'mock-token',
        refreshToken: 'mock-token'
      });
      expect(jwt.sign).toHaveBeenCalledTimes(2);
      expect(dependencies.redisClient.set).toHaveBeenCalledWith(
        `refreshToken:mock-token`,
        mockUser.email,
        { EX: 60 * 60 * 60 * 24 * 7 }
      );
    });

    it('should throw error for missing user id', async () => {
      // Arrange
      const userWithoutId = { ...mockUser, id: null };

      // Act & Assert
      await expect(service.generateTokens(userWithoutId as User)).rejects.toThrow('User ID is required');
    });
  });

  describe('Redis initialization', () => {
    it('should initialize Redis connection', async () => {
      // Arrange
      dependencies.redisClient.on.mockImplementation((event, handler) => {
        if (event === 'error') {
          handler(new Error('Redis error'));
        }
      });

      // Act
      await service.initializeRedis();

      // Assert
      expect(dependencies.redisClient.connect).toHaveBeenCalled();
      expect(dependencies.redisClient.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should handle Redis connection failure', async () => {
      // Arrange
      dependencies.redisClient.connect.mockRejectedValue(new Error('Connection failed'));

      // Act & Assert
      await expect(service.initializeRedis()).rejects.toThrow('Connection failed');
    });
  });
});