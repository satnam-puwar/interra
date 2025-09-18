import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities';
import type {
  CreateUserPayload,
  LoginPayload,
  LoginResponse,
  UpdateUserPayload,
  IUserService,
  IUserRepository,
  TokenPayload,
  Tokens,
  TokenStore,
  IEmailService,
  IOtpService,
} from '@domain/interfaces';
import {
  NotFoundError,
  ValidationError,
  UnauthorizedError,
  UnprocessableEntityError,
  ConfigurationError,
  BadValueError,
} from '@intterra/errors';
import cryptoRandomString from 'crypto-random-string';
import { renderTemplate } from '../templates/renderer';

// UserService class provides methods for user-related operations such as registration, login, and verification.
export class UserService implements IUserService {
  private readonly jwtSecret: jwt.Secret;

  // Constructor initializes the UserService with dependencies: userRepo and tokenStore.
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly tokenStore: TokenStore,
    private readonly emailService: IEmailService,
    private readonly otpService: IOtpService,
  ) {
    const secret = process.env['JWT-SECRET'];
    if (secret === undefined || secret === '') {
      throw new ConfigurationError('JWT-SECRET environment variable is not set');
    }
    this.jwtSecret = secret as jwt.Secret;
  }

  // registerUser: Registers a new user by validating the email, checking for existing users,
  // and creating the user using domain entity factory with proper validation.
  async registerUser(
    payload: CreateUserPayload,
  ): Promise<{ user: User; requiresVerification: boolean }> {
    // Validate the email format using a utility method.
    if (!UserService.isValidEmail(payload.email)) {
      throw new BadValueError('Invalid email format');
    }

    // Check if a user with the same email already exists in the repository.
    const existingUser = await this.userRepo.getByEmail(payload.email.toLowerCase());
    if (existingUser) {
      return {
        user: existingUser,
        requiresVerification: false,
      };
    }

    try {
      // Generate a temporary password for the user (should be updated on first login)
      const temporaryPassword = cryptoRandomString({
        length: 16,
        type: 'base64', // Can also be 'numeric', 'alphanumeric', or 'hex'
      });
      const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

      const user = User.create({
        providerId: 'email', // Default provider for email-based registration
        password: hashedPassword,
        email: payload.email.toLowerCase(),
        firstName: '', // Will be filled during profile completion
        lastName: '', // Will be filled during profile completion
        isActive: true,
        lastLoginAt: null,
        picture: null,
      });

      // Save the user using the repository's unified save method (DDD pattern)
      const newUser = await this.userRepo.save(user);

      return {
        user: newUser,
        requiresVerification: true,
      };
    } catch (error) {
      if (error instanceof Error && error.message.includes('already exists')) {
        throw new ValidationError('User with this email or username already exists');
      }
      throw error;
    }
  }

  // loginUser: Authenticates the user using, retrieves the user profile from the repository,
  // updates the last login timestamp using domain methods, and returns authentication tokens.
  async loginUser(payload: LoginPayload): Promise<LoginResponse> {
    try {
      // Authenticate the user and retrieve the response.
      const user = await this.userRepo.getByEmail(payload.email.toLowerCase());
      if (!user) {
        throw new NotFoundError('Invalid credentials');
      }

      // Check if the user's account is active.
      if (!user.isActive) {
        throw new UnauthorizedError('Account is deactivated');
      }

      const isPasswordValid = await bcrypt.compare(payload.password, user.password);
      if (!isPasswordValid) {
        throw new UnauthorizedError('Invalid credentials');
      }

      // Update last login using domain method
      user.updateLastLogin();

      // Save the updated user using the repository's unified save method (DDD pattern)
      await this.userRepo.save(user);

      // Generate tokens
      const tokens = await this.generateTokens(user);

      // Store access token using TTL from JWT expiration
      const ttl = UserService.calculateTokenTTL(tokens.accessToken);
      await this.tokenStore.storeAccessToken(tokens.accessToken, user.id.attributes.value, ttl);

      // Return the user profile along with authentication tokens.
      return {
        user,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    } catch (error) {
      // Handle errors related to email verification or other login issues.
      if (error instanceof Error && error.message.includes('verify your email')) {
        throw new UnauthorizedError('Please verify your email before logging in');
      }
      throw error;
    }
  }

  async getById(id: UUID): Promise<User | null> {
    return this.userRepo.getById(id);
  }

  async updateUserProfile(userId: UUID, payload: UpdateUserPayload): Promise<User> {
    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');

    // Use the domain entity to validate and apply profile changes.
    const updateData: { firstName?: string; lastName?: string } = {};
    if (payload.firstName !== undefined) updateData.firstName = payload.firstName;
    if (payload.lastName !== undefined) updateData.lastName = payload.lastName;

    user.updateProfile(updateData);

    const saved = await this.userRepo.save(user);
    return saved;
  }

  async initiateEmailChange(userId: UUID, newEmail: string): Promise<void> {
    const normalizedNewEmail = newEmail.toLowerCase().trim();
    if (!normalizedNewEmail || !UserService.isValidEmail(normalizedNewEmail)) {
      throw new BadValueError('Invalid email format');
    }

    // fetch user to ensure new email differs from current
    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');
    if (user.email.toLowerCase() === normalizedNewEmail) {
      throw new UnprocessableEntityError('New email must be different from current email');
    }

    // ensure not already used
    const existing = await this.userRepo.getByEmail(normalizedNewEmail);
    if (existing) {
      throw new UnprocessableEntityError('Email already in use');
    }

    // create a short-lived token for email verification
    const payload = { userId: userId.attributes.value, newEmail: normalizedNewEmail };
    const token = jwt.sign(payload, this.jwtSecret, { expiresIn: '1h', algorithm: 'HS256' });

    // emailService and otpService are required and injected by DI; callers should supply mocks in tests

    // Generate and send an OTP to the new email so the user can verify via OTP
    await this.otpService.generateAndSendOtp({ email: normalizedNewEmail, requestedBy: userId });

    const verifyUrl = `${
      process.env.APP_URL ?? 'http://localhost:3000'
    }/user/profile/email/verify?token=${token}`;
    const subject = 'Confirm your new email address';
    const html = renderTemplate('confirm-email', {
      intro: 'Please confirm your new email by clicking the link below:',
      verifyUrl,
      cta: 'Confirm email',
      footer: 'If you did not request this change, please ignore this message.',
    });

    const text = `Please confirm your new email by visiting: ${verifyUrl}\nIf you did not request this change, ignore this message.`;

    await this.emailService.sendEmail({ to: normalizedNewEmail, subject, html, text });
  }

  async confirmEmailChange(userId: UUID, email: string, otp: string): Promise<void> {
    const normalized = email.toLowerCase().trim();
    if (!UserService.isValidEmail(normalized)) {
      throw new BadValueError('Invalid email format');
    }

    const ok = await this.otpService.verifyOtpForEmail(normalized, otp);
    if (!ok) {
      throw new ValidationError('Invalid or expired OTP');
    }

    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');

    // ensure not already taken by another user
    const existing = await this.userRepo.getByEmail(normalized);
    if (existing && existing.id.attributes.value !== userId.attributes.value) {
      throw new ValidationError('Email already in use');
    }

    user.attributes.email = normalized;
    user.updatedAt = new Date();

    await this.userRepo.save(user);
  }

  async confirmEmailChangeWithToken(token: string): Promise<User> {
    let decoded: { userId: string; newEmail: string };
    try {
      decoded = jwt.verify(token, this.jwtSecret, {
        algorithms: ['HS256'],
      }) as unknown as { userId: string; newEmail: string };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ValidationError(`Invalid or expired token: ${msg}`);
    }

    const userId = new UUID(decoded.userId);
    const newEmail = String(decoded.newEmail).toLowerCase().trim();

    // ensure new email is not taken
    const existing = await this.userRepo.getByEmail(newEmail);
    if (existing && existing.id.attributes.value !== userId.attributes.value) {
      throw new ValidationError('Email already in use');
    }

    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');

    user.attributes.email = newEmail;
    user.updatedAt = new Date();

    const saved = await this.userRepo.save(user);
    return saved;
  }

  async deleteUserAccount(
    userId: UUID,
    accessToken?: string,
    refreshToken?: string,
  ): Promise<void> {
    const user = await this.userRepo.getById(userId);
    if (!user) {
      // Idempotent: silently return if already deleted
      return;
    }

    // Delete user record first (cascade / FKs handled at DB layer). Could be swapped for soft-delete later.
    await this.userRepo.deleteById(userId);

    const revocations: Promise<unknown>[] = [];
    if (typeof accessToken === 'string' && accessToken.length > 0) {
      revocations.push(this.tokenStore.revokeAccessToken(accessToken));
    }
    if (typeof refreshToken === 'string' && refreshToken.length > 0) {
      revocations.push(this.tokenStore.revokeRefreshToken(refreshToken));
    }
    if (revocations.length > 0) {
      await Promise.allSettled(revocations);
    }
  }

  async generateTokens(user: User): Promise<Tokens> {
    const payload: TokenPayload = {
      userId: user.id.attributes.value, // Use UUID value for token payload
      email: user.email,
    };

    // Access token (short-lived)
    const accessToken = jwt.sign(payload, this.jwtSecret, {
      expiresIn: '15m',
      algorithm: 'HS256',
    });

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(
      payload,
      this.jwtSecret,
      { expiresIn: '7d', algorithm: 'HS256' }, // 7 days
    );

    // Store refresh token with 7 day expiry using injected tokenStore
    if (user.id == null || user.id.attributes.value === '') {
      throw new Error('User ID is required');
    }

    // Calculate TTL from refresh token expiration
    const refreshTokenTTL = UserService.calculateTokenTTL(refreshToken);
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

  async verifyAccessToken(token: string): Promise<TokenPayload> {
    return new Promise((resolve, reject) => {
      jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] }, (err, decoded) => {
        if (err) return reject(new UnauthorizedError('Invalid or expired token'));
        resolve(decoded as TokenPayload);
      });
    });
  }

  async isTokenStillActive(token: string): Promise<boolean> {
    const result = await this.tokenStore.getAccessTokenUserId(token);
    return result != null && result !== '';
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

  async refreshAccessToken(refreshToken: string): Promise<Tokens> {
    const userIdString = await this.tokenStore.getRefreshTokenUserId(refreshToken);
    if (userIdString === null || userIdString === undefined) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Convert string ID to UUID for repository call
    const userId = new UUID(userIdString);

    // Get user from database
    const user = await this.userRepo.getById(userId);
    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    // Generate new tokens
    const tokens = await this.generateTokens(user);

    const ttl = UserService.calculateTokenTTL(tokens.accessToken);
    await this.tokenStore.storeAccessToken(tokens.accessToken, user.id.attributes.value, ttl);

    // Revoke the old refresh token after successful generation of new tokens
    await this.tokenStore.revokeRefreshToken(refreshToken);

    return tokens;
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    await this.tokenStore.revokeRefreshToken(refreshToken);
  }

  // isValidEmail: A private static utility method to validate email format using a regular expression.
  private static isValidEmail(email: string): boolean {
    // Use a regular expression to check if the email format is valid.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}
