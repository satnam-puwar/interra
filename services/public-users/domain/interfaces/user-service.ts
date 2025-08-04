import type { User } from '@domain/entities';

// CreateUserPayload: Represents the payload required for creating a new user.
export interface CreateUserPayload {
  email: string; // User's email address.
  password: string; // User's password.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  userName: string; // User's username.
  address: string; // User's address.
  gender: string; // User's gender.
  agencies: string; // Associated agencies for the user.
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
// IUserService: Interface defining methods for user-related operations.
export interface IUserService {

  // registerUser: Registers a new user.
  // Accepts a payload containing user details and returns the created user along with
  //  a flag indicating if email verification is required.
  registerUser(payload: CreateUserPayload): Promise<{ user: User; requiresVerification: boolean }>;

  // loginUser: Authenticates a user.
  // Accepts a payload containing login credentials and returns authentication tokens along with the user details.
  loginUser(payload: LoginPayload): Promise<LoginResponse>;

  // verifyUser: Verifies a user's account.
  // Accepts the username and confirmation code for verification.
  verifyUser(userName: string, confirmationCode: string): Promise<void>;
}