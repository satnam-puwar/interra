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
  TokenStore,
  TokenPayload,
} from '@domain/interfaces';
import { ValidationError, NotFoundError, ConfigurationError } from '@intterra/errors';
import crypto from 'crypto';
import * as jwt from 'jsonwebtoken';

export class OtpService implements IOtpService {
  private readonly OTP_LENGTH = 6;
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly jwtSecret: string;
  private readonly accessTokenExpiry: string | undefined;
  private readonly refreshTokenExpiry: string | undefined;

  constructor(
    private readonly otpRepo: OtpRepository,
    private readonly emailService: IEmailService,
    private readonly userRepo: IUserRepository,
    private readonly tokenStore: TokenStore,
  ) {
    const secret = process.env.JWT_SECRET;
    if (secret === undefined || secret === '') {
      throw new ConfigurationError('JWT_SECRET environment variable is not set');
    }
    this.jwtSecret = secret;
    this.accessTokenExpiry = process.env.JWT_EXPIRES_IN;
    this.refreshTokenExpiry = process.env.REFRESH_EXPIRES_IN;
  }

  async generateAndSendOtp(payload: GenerateOtpPayload): Promise<void> {
    const otpCode = crypto
      .randomInt(10 ** (this.OTP_LENGTH - 1), 10 ** this.OTP_LENGTH - 1)
      .toString();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    // First, invalidate any existing active OTPs for this email
    await this.invalidateExistingOtps(payload.email);

    // CREATE entity using domain factory (with validation)
    const otp = Otp.create({
      email: payload.email,
      otpCode,
      expiresAt,
    });

    console.log(
      `Generated OTP for ${payload.email}: ${otpCode} (expires at ${expiresAt.toISOString()})`,
    );
    // SAVE via repository
    await this.otpRepo.save(otp);
    await this.sendOtpEmail(payload.email, otpCode);
  }

  private async invalidateExistingOtps(email: string): Promise<void> {
    // Find all active OTPs for this email
    const activeOtps = await this.otpRepo.findActiveOtpsByEmail(email.toLowerCase());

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
    const otpRecord = await this.otpRepo.findByEmailAndCode(email.toLowerCase(), otpCode);

    if (!otpRecord || otpRecord.isValid() !== true) {
      return {
        accessToken: '',
        refreshToken: '',
        isValid: false,
      };
    }

    // USE domain method to mark as used
    otpRecord.markAsUsed();

    // SAVE updated entity
    await this.otpRepo.save(otpRecord);

    // Generate tokens
    const tokens = await this.generateTokens(user);

    // Store access token in Redis with TTL from JWT expiration
    const ttl = OtpService.calculateTokenTTL(tokens.accessToken);
    await this.tokenStore.storeAccessToken(tokens.accessToken, user.id.attributes.value, ttl);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      isValid: true,
    };
  }

  async verifyOtpForEmail(email: string, otpCode: string): Promise<boolean> {
    // Normalize email to avoid case mismatches
    const normalizedEmail = String(email).toLowerCase().trim();

    try {
      const consumed = await this.otpRepo.consumeByEmailAndCode(normalizedEmail, otpCode);
      return consumed === true;
    } catch {
      return false;
    }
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

  // Calculate TTL (time to live) in seconds from JWT token expiration
  private static calculateTokenTTL(token: string): number {
    try {
      const decoded = jwt.decode(token) as { exp?: number };

      if (decoded == null || typeof decoded.exp !== 'number') {
        // Fallback to 15 minutes if exp is not present or invalid
        return 60 * 15;
      }

      const currentTime = Math.floor(Date.now() / 1000);
      const ttl = decoded.exp - currentTime;

      // Ensure TTL is positive, fallback to 15 minutes if token is already expired
      return ttl > 0 ? ttl : 60 * 15;
    } catch {
      // Fallback to 15 minutes if token cannot be decoded
      return 60 * 15;
    }
  }

  async generateTokens(user: User): Promise<Tokens> {
    // Validate user ID early
    if (!user.id?.attributes?.value) {
      throw new Error('User ID is required');
    }

    // Ensure we have plain string values for JWT payload
    const payload: TokenPayload = {
      userId: String(user.id.attributes.value), // Extract UUID string value
      email: String(user.email), // Force string conversion
    };

    const accessTokenExpiry: string = this.accessTokenExpiry ?? '15m';
    const refreshTokenExpiry: string = this.refreshTokenExpiry ?? '7d';

    // Access token (short-lived)
    const accessToken = jwt.sign(payload, this.jwtSecret, {
      // 15 minutes default
      expiresIn: accessTokenExpiry,
      algorithm: 'HS256',
    } as jwt.SignOptions);

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(payload, this.jwtSecret, {
      // 7 days default
      expiresIn: refreshTokenExpiry,
      algorithm: 'HS256',
    } as jwt.SignOptions);

    // Store refresh token in Redis with longer expiry
    const refreshTokenTTL = OtpService.calculateTokenTTL(refreshToken);
    await this.tokenStore.storeRefreshToken(
      refreshToken,
      user.id.attributes.value,
      refreshTokenTTL,
    );

    return {
      accessToken,
      refreshToken,
    };
  }
}
