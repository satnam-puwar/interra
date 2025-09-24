// public-users/domain/interfaces/external-auth-service.ts

import type { User } from '@domain/entities';

/**
 * Payload for signing up with an external provider.
 * Follows the structure from public_portal_api_contract.pdf.
 */
export interface ExternalSignupPayload {
  provider: 'google' | 'apple' | 'microsoft';
  providerToken: string;
  providerUserData: {
    email: string;
    name: string;
    providerId: string;
  };
}

/**
 * Response after a successful external sign-up or login.
 */
export interface ExternalAuthResponse {
  user: User;
  accessToken: string; // Our application's JWT
  refreshToken: string; // Refresh token for renewing authentication
  redirectUrl: string;
}

export interface IExternalAuthService {
  /**
   * Handles user registration and login via an external provider.
   * @param payload - The external sign-up payload.
   * @returns A promise that resolves with the auth response.
   */
  processExternalSignup(payload: ExternalSignupPayload): Promise<ExternalAuthResponse>;
}
