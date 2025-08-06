import type { IGoogleAuthService, GoogleUserProfile } from '@domain/interfaces';
import { UnauthorizedError, ValidationError } from '@intterra/errors';
import { OAuth2Client } from 'google-auth-library';

/**
 * A service to handle REAL Google token verification using the official library.
 */
export class GoogleAuthService implements IGoogleAuthService {
  private readonly client: OAuth2Client;
  private readonly clientId: string;

  constructor() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    // FIX: More explicit check for environment variable
    if (clientId == null || clientId === '') {
      throw new Error("GOOGLE_CLIENT_ID environment variable is not set.");
    }
    this.clientId = clientId;
    this.client = new OAuth2Client(this.clientId);
  }

  public async verifyToken(token: string): Promise<GoogleUserProfile> {
    // FIX: More explicit check for token
    if (token == null || token === '') {
      throw new UnauthorizedError('Invalid Google provider token: token is missing.');
    }

    try {
      const ticket = await this.client.verifyIdToken({
        idToken: token,
        audience: this.clientId,
      });

      const payload = ticket.getPayload();

      // FIX: More explicit check for payload
      if (payload == null) {
        throw new UnauthorizedError('Invalid Google provider token: payload is missing.');
      }

      // FIX: More explicit checks for payload properties
      if (
        payload.sub == null || payload.sub === '' ||
        payload.email == null || payload.email === '' ||
        payload.given_name == null || payload.given_name === '' ||
        payload.family_name == null || payload.family_name === ''
      ) {
        throw new ValidationError('Google token payload is missing required fields (sub, email, name).');
      }

      return {
        providerId: payload.sub,
        email: payload.email,
        firstName: payload.given_name,
        lastName: payload.family_name,
        picture: payload.picture ?? '',
      };

    } catch (error) {
      console.error("Google token verification failed:", error);
      throw new UnauthorizedError('Invalid Google provider token.');
    }
  }
}