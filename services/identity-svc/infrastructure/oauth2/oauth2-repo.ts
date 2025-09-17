import type { ExternalauthConfig } from './oauth2-config';
import { getExternalauthConfig } from './oauth2-config';
import type {
  IOauth2Repository,
  AuthUrlResponse,
  Oauth2Data,
  ExchangeCodeResponse,
  Oauth2CreatePayload,
  Oauth2CreateResponse,
  ForgetPasswordPayload,
  ForgetPasswordResponse,
} from '@domain/interfaces';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class ExternalAuthRepository implements IOauth2Repository {
  private readonly config: ExternalauthConfig;

  constructor() {
    this.config = getExternalauthConfig();
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }
  }

  async getAuthUrl(state: string): Promise<AuthUrlResponse> {
    try {
      const params = new URLSearchParams({
        client_id: this.config.clientId,
        redirect_uri: this.config.redirectUri ?? '',
        response_type: 'code',
        scope: 'openid email profile',
        state: state,
      });

      return Promise.resolve({
        authUrl: `${this.config.baseUrl}/oauth2/authorize?${params.toString()}`,
      });
    } catch {
      throw new UnauthorizedError('Failed to retrieve authorization URL');
    }
  }

  async exchangeCodeForTokens(code: string): Promise<ExchangeCodeResponse> {
    try {
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.redirectUri ?? '',
      });

      const response = await fetch(`${this.config.baseUrl}/oauth2/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      return {
        accessToken: data.access_token,
        idToken: data.id_token,
        scope: data.scope,
        userId: data.userId,
        tokenType: data.token_type,
      };
    } catch {
      throw new UnauthorizedError('Failed to exchange code for tokens');
    }
  }

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async decodeIdToken(idToken: string): Promise<Oauth2Data> {
    try {
      const decoded = jwt.decode(idToken) as Oauth2Data;

      if (!decoded?.sub) {
        throw new UnauthorizedError('Invalid ID token: missing subject (sub) claim');
      }

      return Promise.resolve(decoded);
    } catch {
      throw new UnauthorizedError('Invalid ID token');
    }
  }

  async createAuthExternalUser(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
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

      const response = await fetch(`${this.config.baseUrl}/api/user`, {
        method: 'POST',
        headers: {
          Authorization: this.config.apiKey!,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      return {
        authId: data.user.id,
        email: payload.email,
      };
    } catch (error) {
      console.error('Error creating external auth user:', error);
      throw new UnauthorizedError('Failed to create external auth user');
    }
  }

  async updateAuthExternalUserEmail(authId: UUID, email: string): Promise<void> {
    try {
      const userData = {
        user: {
          email: email,
        },
      };
      const response = await fetch(`${this.config.baseUrl}/api/user/${authId.attributes.value}`, {
        method: 'PUT',
        headers: {
          Authorization: this.config.apiKey!,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return Promise.resolve();
    } catch {
      throw new UnauthorizedError('Failed to update external auth user email');
    }
  }

  async deleteAuthExternalUser(authId: UUID): Promise<void> {
    try {
      const response = await fetch(
        `${this.config.baseUrl}/api/user/${authId.attributes.value}?hardDelete=true`,
        {
          method: 'DELETE',
          headers: {
            Authorization: this.config.apiKey!,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return Promise.resolve();
    } catch {
      throw new UnauthorizedError('Failed to delete external auth user');
    }
  }

  async createAuthExternalStaff(payload: Oauth2CreatePayload): Promise<Oauth2CreateResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }

    try {
      // Step 1: Check if user already exists
      const searchRes = await fetch(
        `${this.config.baseUrl}/api/user?email=${encodeURIComponent(payload.email)}`,
        {
          headers: { Authorization: this.config.apiKey },
        },
      );

      let userId: string | undefined;

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (typeof searchData.user === 'object' && searchData.user !== null) {
          userId = searchData.user.id; // ✅ User already exists
        }
      }

      // Step 2: If not found → create user
      if (userId === null || userId === undefined || userId.trim() === '') {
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

        const createRes = await fetch(`${this.config.baseUrl}/api/user`, {
          method: 'POST',
          headers: {
            Authorization: this.config.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(userData),
        });

        if (!createRes.ok) {
          const errText = await createRes.text();
          throw new Error(`FusionAuth create user failed: ${createRes.status} - ${errText}`);
        }

        const createData = await createRes.json();
        userId = createData.user.id;
      }

      if (userId === null || userId === undefined || userId.trim() === '') {
        throw new UnauthorizedError('Failed to resolve FusionAuth user');
      }

      // Step 3: Send magic login email using template
      const emailRes = await fetch(
        `${this.config.baseUrl}/api/email/send/${this.config.magicLoginTemplateId}`,
        {
          method: 'POST',
          headers: {
            Authorization: this.config.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            userIds: [userId], // or recipientEmails: [payload.email] if no user yet
            requestData: {
              firstName: payload.firstName,
              lastName: payload.lastName,
            },
          }),
        },
      );

      if (!emailRes.ok) {
        const errText = await emailRes.text();
        throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
      }

      return {
        authId: userId,
        email: payload.email,
      };
    } catch (err) {
      console.error('FusionAuth error:', err);
      throw new UnauthorizedError('Failed to create or send magic link to user');
    }
  }

  async sendForgotPasswordUrl(payload: ForgetPasswordPayload): Promise<ForgetPasswordResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }

    try {
      // Step 1: Search user by email
      const searchRes = await fetch(
        `${this.config.baseUrl}/api/user?email=${encodeURIComponent(payload.email)}`,
        {
          headers: { Authorization: this.config.apiKey },
        },
      );

      let userEmail: string | undefined;

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (typeof searchData.user === 'object' && searchData.user !== null) {
          userEmail = searchData.user.email;
        }
      }
      // Optionally fetch and update the forgot-password email template to replace ${baseUrl}
      if (
        typeof this.config.passwordResetTemplateId === 'string' &&
        this.config.passwordResetTemplateId.length > 0
      ) {
        try {
          const headers: Record<string, string> = {
            Authorization: this.config.apiKey,
          };

          // Fetch the template
          const tplRes = await fetch(
            `${this.config.baseUrl}/api/email/template/${this.config.passwordResetTemplateId}`,
            { headers },
          );
          if (!tplRes.ok) {
            console.warn('Template fetch failed:', tplRes.status);
          }

          const { emailTemplate } = await tplRes.json();

          let html = emailTemplate.defaultHtmlTemplate ?? emailTemplate.defaultHtml ?? '';
          let text = emailTemplate.defaultTextTemplate ?? emailTemplate.defaultText ?? '';

          // Replace ${baseUrl} with actual baseUrl
          html = html.replace(/\$\{baseUrl\}/g, this.config.baseUrl);
          text = text.replace(/\$\{baseUrl\}/g, this.config.baseUrl);

          // Update template only if changed
          await fetch(`${this.config.baseUrl}/api/email/template/${emailTemplate.id}`, {
            method: 'PUT',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              emailTemplate: {
                ...emailTemplate,
                defaultHtmlTemplate: html,
                defaultTextTemplate: text,
              },
            }),
          });
        } catch (e) {
          console.warn('Template update skipped:', e);
        }
      }

      // Step 2: Only send password reset email if the user exists
      if (!(typeof userEmail === 'string' && userEmail.length > 0)) {
        return { message: 'If an account exists, a password reset email has been sent.', url: '' };
      }
      const reqBody: Record<string, unknown> = { loginId: userEmail };

      const emailRes = await fetch(`${this.config.baseUrl}/api/user/forgot-password`, {
        method: 'POST',
        headers: {
          Authorization: this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(reqBody),
      });

      if (!emailRes.ok) {
        const errText = await emailRes.text();
        throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
      }
      // Return generic message to avoid user enumeration
      return { message: 'If an account exists, a password reset email has been sent.', url: '' };
    } catch (err) {
      console.error('FusionAuth forgot password error:', err);
      throw new UnauthorizedError('Failed to send forgot password email');
    }
  }
}
