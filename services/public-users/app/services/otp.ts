import type { User } from '@domain/entities';
import { Otp } from '@domain/entities';
import type {
  IOtpService,
  GenerateOtpPayload,
  VerifyOtpPayload,
  VerifyOtpResponse,
  OtpRepository,
  IEmailService,
  Tokens,
  IUserRepository,
} from '@domain/interfaces';
import { ValidationError, NotFoundError, ConfigurationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { createClient } from 'redis';
export class OtpService implements IOtpService {
  private readonly OTP_LENGTH = 6;
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly jwtSecret: string;
  private readonly accessTokenExpiry: string | undefined;
  private readonly refreshTokenExpiry: string | undefined;
  private readonly redisClient = createClient({
    url: ((): string => {
      const url = process.env['REDIS-URL'] ?? process.env['REDIS-URL'];
      // Handle null/undefined explicitly before using string methods
      if (url == null || url.trim() === '') {
        // Allow a local default only for tests
        if ((process.env['NODE-ENV'] ?? process.env.NODE_ENV) === 'test') {
          return 'redis://localhost:6379';
        }
        throw new ConfigurationError('Missing REDIS-URL environment variable');
      }
      return url;
    })(),
  });

  constructor(
    private readonly otpRepo: OtpRepository,
    private readonly emailService: IEmailService,
    private readonly userRepo: IUserRepository,
  ) {
    const secret = process.env['JWT-SECRET'];
    if (secret === undefined || secret === '') {
      throw new ConfigurationError('JWT-SECRET environment variable is not set');
    }
    this.jwtSecret = secret;
    this.accessTokenExpiry = process.env['JWT-EXPIRES-IN'];
    this.refreshTokenExpiry = process.env['REFRESH-EXPIRES-IN'];
    this.initializeRedis().catch((err: unknown) => {
      console.error('Redis initialization failed:', err);
    });
  }

  private async initializeRedis(): Promise<void> {
    await this.redisClient.connect();
    this.redisClient.on('error', (err: unknown) => {
      if (err instanceof Error) {
        console.error('Redis Client Error', err.message);
      } else {
        console.error('Unknown Redis Client Error', err);
      }
    });
  }

  async generateAndSendOtp(payload: GenerateOtpPayload): Promise<void> {
    const otpCode = crypto
      .randomInt(10 ** (this.OTP_LENGTH - 1), 10 ** this.OTP_LENGTH - 1)
      .toString();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    // First, invalidate any existing active OTPs for this email
    await this.invalidateExistingOtps(payload.email);

    // CREATE entity using domain factory (with validation)
    const otp = Otp.create(
      {
        email: payload.email,
        otpCode,
        expiresAt,
      },
      payload.requestedBy ?? new UUID(), // Use provided UUID or generate new one
    );

    // SAVE via repository
    await this.otpRepo.save(otp);
    await this.sendOtpEmail(payload.email, otpCode);
  }

  private async invalidateExistingOtps(email: string): Promise<void> {
    // Find all active OTPs for this email
    const activeOtps = await this.otpRepo.findActiveOtpsByEmail(email);

    // Mark all existing active OTPs as used to invalidate them
    for (const otp of activeOtps) {
      otp.markAsUsed();
      await this.otpRepo.save(otp);
    }
  }

  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse> {
    const { email, otpCode } = payload;

    if (!email || !otpCode) {
      throw new ValidationError('Email and OTP are required.');
    }

    const user = await this.userRepo.getByEmail(email.toLowerCase());

    if (!user) {
      throw new NotFoundError('User profile not found');
    }

    // FIND existing OTP entity
    const otpRecord = await this.otpRepo.findByEmailAndCode(email, otpCode);

    if (!otpRecord || otpRecord.isValid() !== true) {
      return {
        accessToken: '',
        isValid: false,
      };
    }

    // USE domain method to mark as used
    otpRecord.markAsUsed();

    // SAVE updated entity
    await this.otpRepo.save(otpRecord);

    // Generate tokens
    const tokens = await this.generateTokens(user);
    // Store access token in Redis with expiry (optional)
    await this.redisClient.set(
      `accessToken:${tokens.accessToken}`,
      user.email, // Safe string conversion
      { EX: 60 * 15 }, // 15 mins
    );
    return {
      accessToken: tokens.accessToken,
      isValid: true,
    };
  }

  async verifyOtpForEmail(email: string, otpCode: string): Promise<boolean> {
    // Normalize email to avoid case mismatches
    const normalizedEmail = String(email).toLowerCase().trim();

    // Prefer an atomic consume operation in the repository which marks the
    // OTP as used only if it exists, is unused, and not expired. The repo
    // implementation should return whether a row was affected.
    if (typeof (this.otpRepo as any).consumeByEmailAndCode === 'function') {
      try {
        const consumed = await (this.otpRepo as any).consumeByEmailAndCode(
          normalizedEmail,
          otpCode,
        );
        return consumed === true;
      } catch {
        return false;
      }
    }

    // Fallback: existing two-step find/validate/save flow (legacy repositories)
    const otpRecord = await this.otpRepo.findByEmailAndCode(normalizedEmail, otpCode);
    // Explicitly handle null/undefined first to satisfy strict-boolean-expressions
    if (otpRecord === null || otpRecord === undefined) return false;

    const isValid = otpRecord.isValid();
    if (isValid !== true) return false;

    otpRecord.markAsUsed();
    await this.otpRepo.save(otpRecord);
    return true;
  }

  private async sendOtpEmail(email: string, otpCode: string): Promise<void> {
    const subject = 'Your Intterra Registration OTP';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>Intterra Registration Verification</h2>
        <p>Your One-Time Password (OTP) is:</p>
        <h1 style="font-size: 32px; letter-spacing: 3px;">${otpCode}</h1>
        <p>This OTP will expire in ${this.OTP_EXPIRY_MINUTES} minutes.</p>
      </div>
    `;

    await this.emailService.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }

  async generateTokens(user: User): Promise<Tokens> {
    // Validate user ID early
    if (!user.id?.attributes?.value) {
      throw new Error('User ID is required');
    }

    // Ensure we have plain string values for JWT payload
    const payload = {
      userId: String(user.id.attributes.value), // Extract UUID string value
      email: String(user.email), // Force string conversion
    };

    const accessTokenExpiry: string = this.accessTokenExpiry ?? '15m';
    const refreshTokenExpiry: string = this.refreshTokenExpiry ?? '7d';

    // Access token (short-lived)
    const accessToken = jwt.sign(payload, this.jwtSecret, {
      expiresIn: accessTokenExpiry, // 15 minutes default
      algorithm: 'HS256',
    } as jwt.SignOptions);

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(payload, this.jwtSecret, {
      expiresIn: refreshTokenExpiry, // 7 days default
      algorithm: 'HS256',
    } as jwt.SignOptions);

    // Store refresh token in Redis with longer expiry
    await this.redisClient.set(
      `refreshToken:${refreshToken}`,
      String(user.email), // Force string conversion
      { EX: 60 * 60 * 24 * 7 },
    );

    return {
      accessToken,
      refreshToken,
    };
  }
}
