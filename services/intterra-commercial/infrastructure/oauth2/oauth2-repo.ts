import axios from 'axios';
import type { ExternalauthConfig } from './oauth2-config';
import { getExternalauthConfig } from './oauth2-config';
import type { IOauth2Repository, AuthUrlResponse, Oauth2Data, ExchangeCodeResponse, Oauth2CreatePayload, Oauth2CreateResponse } from '@domain/interfaces';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '@intterra/errors';

export class ExternalAuthRepository implements IOauth2Repository {
  private readonly config: ExternalauthConfig;

  constructor() {
    this.config = getExternalauthConfig();
  }

  async getAuthUrl(state: any): Promise<AuthUrlResponse> {
    try {

      const params = new URLSearchParams({
        client_id: this.config.clientId,
        redirect_uri: this.config.redirectUri ?? '',
        response_type: 'code',
        scope: 'openid email profile',
        state: state
      });

      return Promise.resolve({ authUrl: `${this.config.baseUrl}/oauth2/authorize?${params.toString()}` });

    } catch (error) {
      console.error('Error retrieving user info:', error);
      throw new UnauthorizedError('Failed to retrieve authorization URL');
    }
  }

  async exchangeCodeForTokens(code: any): Promise<ExchangeCodeResponse> {
    try {

      const response = await axios.post(
        `${this.config.baseUrl}/oauth2/token`,
        {
          grant_type: 'authorization_code',
          code,
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          redirect_uri: this.config.redirectUri,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      return {
        accessToken: response.data.access_token,
        idToken: response.data.id_token,
        scope: response.data.scope,
        userId: response.data.userId,
        tokenType: response.data.token_type
      };
    } catch (error) {
      console.error('Error retrieving user info:', error);
      throw new UnauthorizedError('Failed to exchange code for tokens');
    }
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async decodeIdToken(idToken: any): Promise<Oauth2Data> {
    try {

      const decoded = jwt.decode(idToken) as Oauth2Data;

      if (!decoded?.sub) {
        throw new UnauthorizedError('Invalid ID token: missing subject (sub) claim');
      }

      return Promise.resolve(decoded);
    } catch (error) {
      console.error('Error decoding ID token:', error);
      throw new UnauthorizedError('Invalid ID token');
    }
  }

  async createAuthExternalUser(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }
    try {

      const userData = {
        user: {
          email: payload.email,
          password: payload.password,
          firstName: payload.firstName,
          lastName: payload.lastName,
          passwordChangeRequired: true,
        },
        registration: {
          applicationId: this.config.clientId,
          verified: true,
        },
        sendSetPasswordEmail: false,
      };

      const response = await axios(`${this.config.baseUrl}/api/user`, {
        method: 'POST',
        headers: {
          'Authorization': this.config.apiKey,
        },
        data: userData,
      });

      return {
        authId: response.data.user.id,
        email: payload.email
      };
    } catch (error) {
      console.error('Error creating external auth user:', error);
      console.error('Error retrieving user info:', error);
      throw new UnauthorizedError('Failed to create external auth user');
    }
  }
}