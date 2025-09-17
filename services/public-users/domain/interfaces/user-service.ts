import type { User } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

// CreateUserPayload: Represents the payload required for creating a new user.
export interface CreateUserPayload {
  email: string;
}

// LoginPayload: Represents the payload required for user login.
export interface LoginPayload {
  email: string;
  password: string;
}

// LoginResponse: Represents the response after a user logs in via .
export interface LoginResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}
export interface TokenPayload {
  userId: string;
  email: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface UpdateUserPayload {
  firstName?: string;
  lastName?: string;
}

/**
 * Interface for user-related service operations.
 *
 * Provides methods for user registration, authentication, profile management,
 * email change flows, token verification, and account deletion.
 *
 * Implementations should handle user lifecycle events, security checks,
 * and ensure idempotency where applicable.
 */
export interface IUserService {
  /**
   * Registers a new user.
   * Accepts a payload containing user details and returns the created user along with
   * a flag indicating if email verification is required.
   * @param payload - The user details.
   */
  registerUser(payload: CreateUserPayload): Promise<{ user: User; requiresVerification: boolean }>;

  /**
   * Logs in a user with the provided credentials.
   * Accepts a payload containing login credentials and returns authentication tokens along with the user details.
   * @param payload - The login credentials.
   */
  loginUser(payload: LoginPayload): Promise<LoginResponse>;

  getById(id: UUID): Promise<User | null>;

  /**
   * Verifies a JWT access token and returns the token payload.
   * @param token - The JWT token to verify.
   */
  verifyAccessToken(token: string): Promise<TokenPayload>;

  /**
   * Checks if a JWT token is still cached within the token store.
   * @param token - The JWT token to check.
   */
  isTokenStillActive(token: string): Promise<boolean>;

  /**
   * Updates a user's profile information.
   * @param userId - The ID of the user to update.
   * @param payload - The data to update.
   * @returns The updated user.
   */
  updateUserProfile(userId: UUID, payload: UpdateUserPayload): Promise<User>;

  /**
   * Initiates an email change flow for a user.
   * Sends a verification email to the new address containing a token/link.
   */
  initiateEmailChange(userId: UUID, newEmail: string): Promise<void>;

  /**
   * Confirms an email change using OTP verification.
   */
  confirmEmailChange(userId: UUID, email: string, otp: string): Promise<void>;

  /**
   * Confirm an email change using a signed token (from verification link).
   */
  confirmEmailChangeWithToken(token: string): Promise<User>;

  /**
   * Refreshes an access token using a valid refresh token.
   * Single-use, atomic rotation required: consumes refresh token atomically,
   * generates new access and refresh tokens, preventing replay attacks.
   * @param refreshToken - The refresh token to exchange for new tokens.
   * @returns New access and refresh tokens.
   */
  refreshAccessToken(refreshToken: string): Promise<Tokens>;

  /**
   * Revokes a refresh token, making it invalid for future use.
   * @param refreshToken - The refresh token to revoke.
   */
  revokeRefreshToken(refreshToken: string): Promise<void>;

  /**
   * Permanently deletes the user account identified by userId. Should be idempotent.
   * Implementations may ignore missing users. Tokens (if provided) can be revoked.
   */
  deleteUserAccount(userId: UUID, accessToken?: string, refreshToken?: string): Promise<void>;
}
