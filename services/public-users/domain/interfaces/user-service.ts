import type { User } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

// CreateUserPayload: Represents the payload required for creating a new user.
export interface CreateUserPayload {
  email: string; // User's email address.
}

// LoginPayload: Represents the payload required for user login.
export interface LoginPayload {
  email: string; // User's email address.
  password: string; // User's password.
}

// LoginResponse: Represents the response after a user logs in via .
export interface LoginResponse {
  user: User; // The logged-in user's details.
  accessToken: string; // Access token for authentication.
  refreshToken: string; // Refresh token for renewing authentication.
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

// IUserService: Interface defining methods for user-related operations.
export interface IUserService {
  // registerUser: Registers a new user.
  // Accepts a payload containing user details and returns the created user along with
  //  a flag indicating if email verification is required.
  registerUser(payload: CreateUserPayload): Promise<{ user: User; requiresVerification: boolean }>;

  // loginUser: Authenticates a user.
  // Accepts a payload containing login credentials and returns authentication tokens along with the user details.
  loginUser(payload: LoginPayload): Promise<LoginResponse>;

  getById(id: UUID): Promise<User | null>;

  // verifyAccessToken: Verifies a JWT access token and returns the token payload.
  verifyAccessToken(token: string): Promise<TokenPayload>;

  // updateUserProfile: Update user's profile attributes (first and last name).
  // Use the payload-based method to keep the interface surface minimal.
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
   * Permanently deletes the user account identified by userId. Should be idempotent.
   * Implementations may ignore missing users. Tokens (if provided) can be revoked.
   */
  deleteUserAccount(userId: UUID, accessToken?: string, refreshToken?: string): Promise<void>;
}
