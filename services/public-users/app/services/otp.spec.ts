import { describe, it, beforeEach, expect, vi } from 'vitest';
import type { MockedObject } from 'vitest';
import { OtpService } from './otp';
import type {
  GenerateOtpPayload,
  VerifyOtpPayload,
  OtpRepository,
  IEmailService,
  IUserRepository,
  TokenStore,
} from '@domain/interfaces';
import { ValidationError } from '@intterra/errors';
import crypto from 'crypto';
import { Otp } from '@domain/entities';
import { User } from '@domain/entities/user';

vi.mock('crypto');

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
      consumeByEmailAndCode: vi.fn(),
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
    } as MockedObject<TokenStore>,
  };
}

describe('OtpService', () => {
  let dependencies: ReturnType<typeof mockDependencies>;
  let service: OtpService;

  beforeEach(() => {
    dependencies = mockDependencies();
    vi.stubEnv('JWT_SECRET', 'test-secret');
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
      const payload: GenerateOtpPayload = { email: 'TEST@EXAMPLE.COM' };
      vi.mocked(crypto.randomInt).mockReturnValue(123456 as never);
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([]);

      await service.generateAndSendOtp(payload);

      expect(dependencies.otpRepo.findActiveOtpsByEmail).toHaveBeenCalledWith('test@example.com');
      expect(dependencies.otpRepo.save).toHaveBeenCalled();
      expect(dependencies.emailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'TEST@EXAMPLE.COM',
          subject: 'Your Intterra Registration OTP',
          html: expect.stringContaining(
            '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">',
          ),
        }),
      );
    });

    it('should invalidate existing OTPs before generating a new one', async () => {
      const oldOtp = new Otp({
        email: 'test@example.com',
        otpCode: '654321',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        isUsed: false,
      });
      vi.spyOn(oldOtp, 'isExpired').mockReturnValue(false);
      vi.spyOn(oldOtp, 'markAsUsed');
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([oldOtp]);

      await service.generateAndSendOtp({ email: 'test@example.com' });

      expect(oldOtp.markAsUsed).toHaveBeenCalled();
      expect(dependencies.otpRepo.save).toHaveBeenCalledTimes(2);
    });

    it('should handle email service failure', async () => {
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([]);
      dependencies.emailService.sendEmail.mockRejectedValue(new Error('Email failed'));

      await expect(service.generateAndSendOtp({ email: 'test@example.com' })).rejects.toThrow(
        'Email failed',
      );
    });
  });

  describe('verifyOtp', () => {
    it('should verify valid OTP and return tokens', async () => {
      const payload: VerifyOtpPayload = { email: 'TEST@EXAMPLE.COM', otpCode: '123456' };
      const otp = new Otp({
        email: 'test@example.com',
        otpCode: '123456',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        isUsed: false,
      });
      vi.spyOn(otp, 'isExpired').mockReturnValue(false);
      vi.spyOn(otp, 'isValid').mockReturnValue(true);
      dependencies.otpRepo.findByEmailAndCode.mockResolvedValue(otp);

      const user = new User({
        providerId: 'test-provider',
        email: 'test@example.com',
        password: 'hashed-password',
        firstName: 'Test',
        lastName: 'User',
        isActive: true,
      });
      dependencies.userRepo.getByEmail.mockResolvedValue(user);

      const result = await service.verifyOtp(payload);

      expect(result.isValid).toBe(true);
      expect(dependencies.otpRepo.findByEmailAndCode).toHaveBeenCalledWith(
        'test@example.com',
        '123456',
      );
      expect(dependencies.userRepo.getByEmail).toHaveBeenCalledWith('test@example.com');
      expect(dependencies.otpRepo.save).toHaveBeenCalled();
    });

    it('should throw error for missing email or OTP', async () => {
      await expect(service.verifyOtp({ email: '', otpCode: '' })).rejects.toThrow(ValidationError);
    });
  });

  describe('verifyOtpForEmail', () => {
    it('should verify OTP for normalized email', async () => {
      dependencies.otpRepo.consumeByEmailAndCode.mockResolvedValue(true);

      const result = await service.verifyOtpForEmail('TEST@EXAMPLE.COM', '123456');

      expect(result).toBe(true);
      expect(dependencies.otpRepo.consumeByEmailAndCode).toHaveBeenCalledWith(
        'test@example.com',
        '123456',
      );
    });
  });

  describe('sendOtpEmail', () => {
    it('should send email with correct HTML structure', async () => {
      const payload: GenerateOtpPayload = { email: 'test@example.com' };
      vi.mocked(crypto.randomInt).mockReturnValue(123456 as never);
      dependencies.otpRepo.findActiveOtpsByEmail.mockResolvedValue([]);

      await service.generateAndSendOtp(payload);

      expect(dependencies.emailService.sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'test@example.com',
          html: expect.stringContaining('123456'),
        }),
      );
    });
  });
});
