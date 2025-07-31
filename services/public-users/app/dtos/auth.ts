import type { UserDTO } from "./user";

// RegisterDTO: Represents the payload required for user registration.
export interface RegisterDTO {
  email: string; // User's email address.
  password: string; // User's password.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  userName: string; // User's username.
  address: string; // User's address.
  gender: string; // User's gender.
  agencies: string; // Associated agencies for the user.
}

// RegisterUserDTO: Represents the response after a user is registered.
export interface RegisterUserDTO {
  user: UserDTO; // The registered user's details.
  requiresVerification: boolean; // Indicates if email verification is required.
  message: string; // A message describing the registration status.
}

// LoginDTO: Represents the payload required for user login.
export interface LoginDTO {
  email: string; // User's email address.
  password: string; // User's password.
}

// LoginResponseDTO: Represents the response after a user logs in.
export interface LoginResponseDTO {
  user: UserDTO; // The logged-in user's details.
  accessToken: string; // Access token for authentication.
  idToken: string; // ID token for authentication.
  refreshToken: string; // Refresh token for renewing authentication.
  message: string; // A message describing the login status.
}

// ForgotPasswordDTO: Represents the payload required for initiating a password reset.
export interface ForgotPasswordDTO {
  email: string; // User's email address.
}

// ResetPasswordDTO: Represents the payload required for resetting a password.
export interface ResetPasswordDTO {
  email: string; // User's email address.
  confirmationCode: string; // Confirmation code for password reset.
  newPassword: string; // The new password to set.
}

// ChangePasswordDTO: Represents the payload required for changing a user's password.
export interface ChangePasswordDTO {
  currentPassword: string; // The user's current password.
  newPassword: string; // The new password to set.
}

// UpdateProfileDTO: Represents the payload required for updating a user's profile.
export interface UpdateProfileDTO {
  firstName?: string; // The user's new first name.
  lastName?: string; // The user's new last name.
}

// SuccessResponseDTO: Represents a generic success response.
export interface SuccessResponseDTO {
  message: string; // A message describing the success status.
  success: boolean; // Indicates if the operation was successful.
}

// CognitoLoginResponseDTO: Represents the response from Cognito after a user logs in.
export interface CognitoLoginResponseDTO {
  user: UserDTO; // The logged-in user's details.
  accessToken: string; // Access token for authentication.
  idToken: string; // ID token for authentication.
  refreshToken: string; // Refresh token for renewing authentication.
  message: string; // A message describing the login status.
}

// VerifyUserDTO: Represents the payload required for verifying a user's email.
export interface VerifyUserDTO {
  userName: string; // The user's username.
  confirmationCode: string; // Confirmation code for email verification.
}

// RefreshTokenDTO: Represents the payload required for refreshing an access token.
export interface RefreshTokenDTO {
  refreshToken: string; // Refresh token for renewing authentication.
}

// UpdateProfileDTO: Represents the payload required for updating a user's profile.
export interface UpdateProfileDTO {
  firstName?: string; // The user's new first name.
  lastName?: string; // The user's new last name.
}
