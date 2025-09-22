import type { IGoogleAuthService, GoogleUserProfile } from '@domain/interfaces';
import { UnauthorizedError, ValidationError } from '@intterra/errors';
import { OAuth2Client } from 'google-auth-library';

/**
 * A service to handle REAL Google token verification using the official library.
 */
export class GoogleAuthService implements IGoogleAuthService {
  private client: OAuth2Client;
  private readonly clientIds: string[];

  constructor() {
    const raw = process.env['GOOGLE-CLIENT-IDS'];
    const clientIds = raw
      ?.split(',')
      .map(id => id.trim())
      .filter(id => id.length > 0);

    if (clientIds === undefined || clientIds.length === 0) {
      throw new Error('GOOGLE-CLIENT-IDS environment variable is not set.');
    }
    this.clientIds = clientIds;
    this.client = new OAuth2Client();
  }

  // Test helper to replace the OAuth2 client in unit tests
  public setClientForTest(client: OAuth2Client): void {
    this.client = client;
  }

  public async verifyToken(token: string): Promise<GoogleUserProfile> {
    // FIX: More explicit check for token
    if (token == null || token === '') {
      throw new UnauthorizedError('Invalid Google provider token: token is missing.');
    }

    try {
      const ticket = await this.client.verifyIdToken({
        idToken: token,
        audience: this.clientIds,
      });

      const payload = ticket.getPayload();

      if (payload == null) {
        throw new UnauthorizedError('Invalid Google provider token: payload is missing.');
      }

      if (
        payload.sub == null ||
        payload.sub === '' ||
        payload.email == null ||
        payload.email === '' ||
        payload.given_name == null ||
        payload.given_name === '' ||
        payload.family_name == null ||
        payload.family_name === ''
      ) {
        throw new ValidationError(
          'Missing required fields in Google token payload (sub, email, given_name, family_name).',
        );
      }

      return {
        providerId: payload.sub,
        email: payload.email,
        firstName: payload.given_name,
        lastName: payload.family_name,
        picture: payload.picture ?? '',
      };
    } catch (error) {
      if (error instanceof UnauthorizedError || error instanceof ValidationError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid Google provider token.');
    }
  }
}
