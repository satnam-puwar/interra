// public-users/domain/interfaces/google-auth-service.ts

/**
 * Represents the user profile data returned from Google.
 */
export interface GoogleUserProfile {
  providerId: string;
  email: string;
  firstName: string;
  lastName: string;
  picture?: string; // Make picture optional
}

/**
 * Interface for a service that handles Google token validation and
 * fetching user profiles.
 */
export interface IGoogleAuthService {
  /**
   * Verifies a Google ID token and returns the user's profile.
   * @param token - The ID token from the Google Sign-In client.
   * @returns A promise that resolves with the Google user profile.
   */
  verifyToken(token: string): Promise<GoogleUserProfile>;
}
