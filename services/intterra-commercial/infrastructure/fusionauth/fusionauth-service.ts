import axios from 'axios';
import type {FusionauthConfig} from './fusionauth-config';
import { getFusionauthConfig } from './fusionauth-config';
import type { FusionAuthResponse, IFusionAuthService, AuthUrlResponse, FusionAuthUserData, ExchangeCodeResponse, FusionAuthUserCreatePayload, FusionAuthUserCreateResponse} from '@domain/interfaces';
import jwt from 'jsonwebtoken';

export class FusionAuthService implements IFusionAuthService {
  private readonly config: FusionauthConfig;

  constructor() {
    this.config = getFusionauthConfig();
  }

  //
  async getUserInfo(accessToken: any): Promise<FusionAuthResponse> {
    try {

      const response = await axios.get(
        `${this.config.baseUrl}/oauth2/userinfo`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        }
      );

      return response.data;
    } catch (error) {
      console.error('Error retrieving user info:', error);
      throw new Error('Failed to retrieve user information');
    }
  }

  async getAuthUrl(state :any): Promise<AuthUrlResponse> {
    try {

      const params = new URLSearchParams({
        client_id: this.config.clientId,
        redirect_uri: this.config.redirectUri ?? '',
        response_type: 'code',
        scope: 'openid email profile',
        state: state
      });

      return Promise.resolve({ authUrl: `${this.config.baseUrl}/oauth2/authorize?${params.toString()}`});

    } catch (error) {
      console.error('Error retrieving user info:', error);
      throw new Error('Failed to retrieve user information');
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
      throw new Error('Failed to retrieve user information');
    }
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async decodeIdToken(idToken: any): Promise<FusionAuthUserData> {
    try {

      const decoded = jwt.decode(idToken) as FusionAuthUserData;

      if (!decoded?.sub) {
        throw new Error('Invalid ID token');
      }

      return Promise.resolve(decoded);
    } catch (error) {
      console.error('Error decoding ID token:', error);
      throw new Error('Invalid ID token');
    }
  }

  async createIntteraUser(payload :FusionAuthUserCreatePayload): Promise<FusionAuthUserCreateResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new Error('FusionAuth API key is not configured.');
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

      console.log("userData===>", userData);
      const response = await axios(`${this.config.baseUrl}/api/user`, {
        method: 'POST',
        headers: {
          'Authorization': this.config.apiKey,
        },
        data: userData,
      });
      console.log("response===>", response.data);
      // return response.data.user;
      return {
        fusionAuthId: response.data.user.id,
        email: payload.email
      };
    } catch (error) {
      console.error('Error retrieving user info:', error);
      throw new Error('Failed to retrieve user information');
    }
  }



}