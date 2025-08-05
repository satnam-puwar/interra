import { User } from '@domain/entities';
import type { IOtpService, VerifyOtpPayload, VerifyOtpResponse, OtpRepository, IEmailService, Tokens, TokenPayload,UserRepository } from '@domain/interfaces';
import { ValidationError,NotFoundError } from '@intterra/errors';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { createClient } from 'redis';
export class OtpService implements IOtpService {
  private readonly OTP_LENGTH = 6;
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly jwtSecret: jwt.Secret;
  private readonly accessTokenExpiry: string;
  private readonly refreshTokenExpiry: string;
  private readonly redisClient = createClient({
    url: process.env.REDIS_URL ?? 'redis://localhost:6379'
  });
  constructor(
    private readonly otpRepo: OtpRepository,
    private readonly emailService: IEmailService,
    private readonly userRepo: UserRepository,
    
  ) {
    this.jwtSecret = process.env.JWT_SECRET ?? 'horizonplatform123';
    this.accessTokenExpiry = process.env.JWT_EXPIRES_IN ?? '15m';
    this.refreshTokenExpiry = process.env.REFRESH_EXPIRES_IN ?? '7d';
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
  async generateAndSendOtp(email: string): Promise<void> {
    const otpCode = crypto.randomInt(10 ** (this.OTP_LENGTH - 1), 10 ** this.OTP_LENGTH - 1).toString();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.otpRepo.create({ email, otpCode, expiresAt });
    await this.sendOtpEmail(email, otpCode);
  }

  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse> {
    const { email, otp } = payload;

    if (!email || !otp) {
      throw new ValidationError('Email and OTP are required.');
    }
    
    const user = await this.userRepo.getByEmail(email.toLowerCase());
    
    if (!user) {
      throw new NotFoundError('User profile not found');
    }
    const otpRecord = await this.otpRepo.findByEmailAndCode(email, otp);

    if (!otpRecord) {
      throw new ValidationError('Invalid or expired OTP.');
    }
    await this.otpRepo.markAsUsed(otpRecord.id);
// Generate tokens
const tokens = await this.generateTokens(user);
// Store access token in Redis with expiry (optional)
await this.redisClient.set(
  `accessToken:${tokens.accessToken}`,
  user.email, // Safe string conversion
  { EX: 60 * 60 * 24 * 7 } // 59 minutes in seconds (3540)
);
    return {
      accessToken:tokens.accessToken
    };
  }

  private async sendOtpEmail(email: string, otpCode: string): Promise<void> {
    if (!this.emailService?.sendEmail) {
      throw new Error('Email service not properly initialized');
    }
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
    const payload: TokenPayload = {
      userId:
  user?.id != null && (typeof user.id === 'string' || typeof user.id === 'number')
    ? String(user.id)
    : '',
      email: user.email
    };

    // Access token (short-lived)
    const accessToken = jwt.sign(
      payload,
      this.jwtSecret,
      { expiresIn: '15m' } // 15 minutes
    );

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(
      payload,
      this.jwtSecret,
      { expiresIn: '7d' } // 7 days
    );

    // Store refresh token in Redis with longer expiry
    if (user?.id === null) {
      throw new Error('User ID is required');
    }
    await this.redisClient.set(
      `refreshToken:${refreshToken}`,
      user.email, // Explicit string conversion
      { EX: 60 * 60 * 60 *24 * 7 }
    );

    return {
      accessToken,
      refreshToken
    };
  }
}
