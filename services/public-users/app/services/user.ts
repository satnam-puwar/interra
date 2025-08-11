import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createClient } from 'redis';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities';
import type {
  CreateUserPayload,
  LoginPayload,
  LoginResponse,
  IUserService,
  UserRepository,
  TokenPayload,
  Tokens
} from '@domain/interfaces';
import { NotFoundError, ValidationError, UnauthorizedError } from '@intterra/errors';
import cryptoRandomString from 'crypto-random-string';

// UserService class provides methods for user-related operations such as registration, login, and verification.
export class UserService implements IUserService {

  // Private properties for user repository and authentication service.
  private readonly userRepo: UserRepository;
  private readonly redisClient = createClient({
    url: process.env.REDIS_URL ?? 'redis://localhost:6379'
  });
  private readonly jwtSecret: jwt.Secret;
  // Constructor initializes the UserService with dependencies: userRepo and authService.
  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
    this.jwtSecret = process.env.JWT_SECRET ?? 'horizonplatform123';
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

  // registerUser: Registers a new user by validating the email, checking for existing users,
  // and creating the user using domain entity factory with proper validation.
  async registerUser(payload: CreateUserPayload): Promise<{ user: User; requiresVerification: boolean }> {
    // Validate the email format using a utility method.
    if (!UserService.isValidEmail(payload.email)) {
      throw new ValidationError('Invalid email format');
    }

    // Check if a user with the same email already exists in the repository.
    const existingUser = await this.userRepo.getByEmail(payload.email.toLowerCase());
    if (existingUser) {
      return {
        user: existingUser,
        requiresVerification: false
      };
    }

    try {
      // Generate a temporary password for the user (should be updated on first login)
      const temporaryPassword = cryptoRandomString({
        length: 16,
        type: 'base64', // Can also be 'numeric', 'alphanumeric', or 'hex'
      });
      const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

      // Create the user entity using domain factory with validation
      // For now, use a placeholder UUID for createdBy - this should come from auth context
      const systemUserId = new UUID('00000000-0000-0000-0000-000000000000');

      const user = User.create(
        {
          providerId: 'email', // Default provider for email-based registration
          password: hashedPassword,
          email: payload.email.toLowerCase(),
          firstName: '', // Will be filled during profile completion
          lastName: '', // Will be filled during profile completion
          isActive: true,
          lastLoginAt: null,
          picture: null,
        },
        systemUserId
      );

      // Save the user using the repository's unified save method (DDD pattern)
      const newUser = await this.userRepo.save(user);

      return {
        user: newUser,
        requiresVerification: true
      };
    } catch (error) {
      // Handle errors related to existing users or other registration issues.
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

      // Store access token in Redis with expiry (optional)
      await this.redisClient.set(
        `accessToken:${tokens.accessToken}`,
        user.email, // Safe string conversion
        { EX: 60 * 15 } // 59 minutes in seconds (3540)
      );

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

  // verifyUser: Verifies the user's account using a confirmation code via .
  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async verifyUser(userName: string, confirmationCode: string): Promise<void> {
  // TODO: implement verification logic (e.g., OTP/email code check)
        return Promise.resolve();
    }

  async generateTokens(user: User): Promise<Tokens> {
    const payload: TokenPayload = {
      userId: user.id.attributes.value, // Use UUID value for token payload
      email: user.email
    };

    // Access token (short-lived)
    const accessToken = jwt.sign(payload, this.jwtSecret, {
            expiresIn: '15m',
            algorithm: 'HS256'
         });

    // Refresh token (long-lived)
    const refreshToken = jwt.sign(
      payload,
      this.jwtSecret,
      { expiresIn: '7d', algorithm: 'HS256' } // 7 days
    );

    // Store refresh token in Redis with longer expiry
    if (user.id == null || user.id.attributes.value === '') {
      throw new Error('User ID is required');
    }


    await this.redisClient.set(
      `refreshToken:${refreshToken}`,
      user.id.attributes.value, // Store UUID value as string
      { EX: 60 * 60 * 24 * 7 }
    );

    return {
      accessToken,
      refreshToken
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

  async refreshAccessToken(refreshToken: string): Promise<Tokens> {
    const userIdString = await this.redisClient.get(`refreshToken:${refreshToken}`);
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

    // Delete old refresh token
    await this.redisClient.del(`refreshToken:${refreshToken}`);

    return tokens;
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    await this.redisClient.del(`refreshToken:${refreshToken}`);
  }

  // isValidEmail: A private static utility method to validate email format using a regular expression.
  private static isValidEmail(email: string): boolean {
    // Use a regular expression to check if the email format is valid.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}