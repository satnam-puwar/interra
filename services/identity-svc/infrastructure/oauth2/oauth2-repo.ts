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
  AuthTenantResponseData,
  AuthUserCreatePayloadData,
  ChangePasswordPayload,
} from '@domain/interfaces';
import jwt from 'jsonwebtoken';
import { ConfigurationError, UnauthorizedError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Password policy attributes for FusionAuth tenant creation.
 * This is a complete type definition without using Omit utility type.
 */
export type FusionAuthPasswordPolicy = {
  minLength: number;
  maxLength: number | null;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  enforceHistory: boolean;
  historyCount: number | null;
  enableMaxAge: boolean;
  maxAgeDays: number | null;
  enableMinAge: boolean;
  minAgeDays: number | null;
  requireChangeOnFirstLogin: boolean;
};

/**
 * FusionAuth tenant request body structure for creating a new tenant with password policies.
 * This interface defines the shape of the payload sent to FusionAuth's tenant creation API.
 */
interface FusionAuthTenantBody {
  tenant: {
    name: string;
    passwordValidationRules?: {
      minLength: number;
      maxLength: number | null;
      requireMixedCase: boolean;
      requireNonAlpha: boolean;
      requireNumber: boolean;
      rememberPreviousPasswords: {
        enabled: boolean;
        count: number;
      };
      validateOnLogin: boolean;
    };
    maximumPasswordAge?: {
      enabled: boolean;
      days: number | null;
    };
    minimumPasswordAge?: {
      enabled: boolean;
      seconds: number;
    };
    requireChangePasswordOnFirstLogin?: boolean;
  };
}

export class ExternalAuthRepository implements IOauth2Repository {
  private readonly config: ExternalauthConfig;

  constructor() {
    this.config = getExternalauthConfig();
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

  getLogoutUrl(): string {
    return `${this.config.baseUrl}/oauth2/logout`;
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
        const errorText = await response.text();
        throw new UnauthorizedError(
          `Failed to exchange authorization code for tokens. Status: ${response.status} - ${errorText}`,
        );
      }

      const data = await response.json();

      // Send login notification email via FusionAuth template
      if (
        typeof this.config.loginNotificationTemplateId === 'string' &&
        this.config.loginNotificationTemplateId != null &&
        this.config.loginNotificationTemplateId.trim() !== ''
      ) {
        try {
          const emailRes = await fetch(
            `${this.config.baseUrl}/api/email/send/${this.config.loginNotificationTemplateId}`,
            {
              method: 'POST',
              headers: {
                ...(this.config.apiKey != null ? { Authorization: this.config.apiKey } : {}),
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                userIds: typeof data.userId === 'string' && data.userId.trim() !== '' ? [data.userId] : [],
                requestData: {
                  loginAt: new Date().toISOString(),
                },
              }),
            },
          );
          if (!emailRes.ok) {
            const errText = await emailRes.text();
            console.warn(`Login email send failed: ${emailRes.status} - ${errText}`);
          }
        } catch (e) {
          console.warn('Login email send threw:', e);
        }
      }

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

  async createAuthExternalUser(payload: AuthUserCreatePayloadData): Promise<Oauth2CreateResponse> {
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
          Authorization: this.config.superKey,
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': payload.tenantId.attributes.value,
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Failed to create user in FusionAuth. Status: ${response.status}`;
        try {
          const errorData = JSON.parse(errorText);
          if (errorData.fieldErrors !== null && errorData.fieldErrors !== undefined) {
            errorMessage += ` - Field errors: ${JSON.stringify(errorData.fieldErrors)}`;
          } else {
            errorMessage += ` - ${JSON.stringify(errorData)}`;
          }
        } catch {
          errorMessage += ` - ${errorText}`;
        }
        throw new UnauthorizedError(errorMessage);
      }

      const data = await response.json();

      return {
        authId: new UUID(data.user.id),
        email: payload.email,
      };
    } catch (error) {
      console.error('Error creating external auth user:', error);
      throw new UnauthorizedError(
        `Failed to create external auth user: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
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
        const errorText = await response.text();
        throw new UnauthorizedError(
          `Failed to update user email in FusionAuth. Status: ${response.status} - ${errorText}`,
        );
      }

      return Promise.resolve();
    } catch {
      throw new UnauthorizedError('Failed to update external auth user email');
    }
  }

  async deleteAuthExternalUser(authId: UUID): Promise<void> {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/user/${authId.attributes.value}?hardDelete=true`, {
        method: 'DELETE',
        headers: {
          Authorization: this.config.apiKey!,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new UnauthorizedError(`Failed to delete user from FusionAuth. Status: ${response.status} - ${errorText}`);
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
      const searchRes = await fetch(`${this.config.baseUrl}/api/user?email=${encodeURIComponent(payload.email)}`, {
        headers: { Authorization: this.config.apiKey },
      });

      let userId: string | undefined;

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (typeof searchData.user === 'object' && searchData.user !== null) {
          userId = searchData.user.id; // ✅ User already exists
        }
      }

      // Step 2: If not found → create user
      if (userId === null || userId === undefined || (typeof userId === 'string' && userId.trim() === '')) {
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
          throw new UnauthorizedError(`Failed to create staff user in FusionAuth: ${createRes.status} - ${errText}`);
        }

        const createData = await createRes.json();
        userId = createData.user.id;
      }

      if (userId === null || userId === undefined || userId.trim() === '') {
        throw new UnauthorizedError('Failed to resolve FusionAuth user');
      }

      // Step 3: Send magic login email using template
      const emailRes = await fetch(`${this.config.baseUrl}/api/email/send/${this.config.magicLoginTemplateId}`, {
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
      });

      if (!emailRes.ok) {
        const errText = await emailRes.text();
        throw new ConfigurationError(
          `Failed to send magic link email from FusionAuth: ${emailRes.status} - ${errText}`,
        );
      }

      return {
        authId: new UUID(userId),
        email: payload.email,
      };
    } catch (err) {
      console.error('FusionAuth error:', err);
      throw new UnauthorizedError('Failed to create or send magic link to user');
    }
  }

  async sendForgotPasswordUrl(payload: ForgetPasswordPayload): Promise<void> {
    try {
      const emailRes = await fetch(`${this.config.baseUrl}/api/user/forgot-password`, {
        method: 'POST',
        headers: {
          Authorization: this.config.apiKey as string,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ loginId: payload.email }),
      });

      if (!emailRes.ok) {
        const errText = await emailRes.text();
        throw new ConfigurationError(
          `Failed to send forgot password email from FusionAuth: ${emailRes.status} - ${errText}`,
        );
      }
      return Promise.resolve();
    } catch (err) {
      console.error('FusionAuth forgot password error:', err);
      if (err instanceof ConfigurationError) {
        throw err;
      }
      throw new ConfigurationError('Failed to send forgot password email');
    }
  }

  // Method to verify user password
  async verifyUserPassword(loginId: string, password: string): Promise<boolean> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const body = {
        loginId,
        password,
        applicationId: this.config.clientId,
      };
      const res = await fetch(`${this.config.baseUrl}/api/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.config.apiKey!,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      return Promise.resolve(res.ok);
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        console.error('verifyUserPassword timeout');
      } else {
        console.error(e);
      }
      return Promise.resolve(false);
    } finally {
      clearTimeout(timeout);
    }
  }

  // method to change user password
  async changeUserPassword(payload: ChangePasswordPayload): Promise<void> {
    const { authId, loginId, currentPassword, newPassword } = payload;

    const { apiKey } = this.config;
    if (typeof apiKey !== 'string' || apiKey.trim() === '') {
      throw new ConfigurationError('API key is not configured or is invalid');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      // change password
      const response = await fetch(`${this.config.baseUrl}/api/user/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: apiKey,
        },
        body: JSON.stringify({
          loginId,
          currentPassword,
          password: newPassword,
          applicationId: this.config.clientId,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new UnauthorizedError(`Failed to change password in FusionAuth (${response.status}): ${errorText}`);
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        throw new UnauthorizedError('Password change request timed out');
      }
      if (e instanceof UnauthorizedError || e instanceof ConfigurationError) {
        throw e;
      }
      console.error('Password change request failed:', e);
      throw new UnauthorizedError(e instanceof Error ? e.message : 'Password change failed');
    } finally {
      clearTimeout(timeout);
    }

    // send password change notification email (best-effort)
    const templateId = this.config.passwordChangeTemplateId;
    if (typeof templateId === 'string' && templateId.trim() !== '') {
      const emailController = new AbortController();
      const emailTimeout = setTimeout(() => emailController.abort(), 8000);
      try {
        const emailRes = await fetch(`${this.config.baseUrl}/api/email/send/${templateId}`, {
          method: 'POST',
          headers: {
            Authorization: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ userIds: [authId.attributes.value] }),
          signal: emailController.signal,
        });
        if (!emailRes.ok) {
          // Avoid logging full body to reduce PII risk
          console.warn('Password change email failed:', emailRes.status);
        }
      } catch (emailErr) {
        if (emailErr instanceof Error && emailErr.name === 'AbortError') {
          console.warn('Password change email timeout');
        } else {
          console.warn('Password change email send threw:', emailErr);
        }
      } finally {
        clearTimeout(emailTimeout);
      }
    }
  }

  async createExternalTenant(tenantName: string, policy?: FusionAuthPasswordPolicy): Promise<AuthTenantResponseData> {
    try {
      // Validate password policy compatibility with FusionAuth
      if (policy && policy.requireUppercase !== policy.requireLowercase) {
        throw new ConfigurationError(
          'FusionAuth can only enforce mixed-case passwords; update the password policy to require both uppercase and lowercase or neither.',
        );
      }

      // Validate password history configuration
      if (policy && policy.enforceHistory && (policy.historyCount === null || policy.historyCount === undefined)) {
        throw new ConfigurationError('historyCount must be specified when enforceHistory is true.');
      }

      // Validate maximum password age configuration
      if (
        policy &&
        policy.enableMaxAge &&
        (policy.maxAgeDays === null || policy.maxAgeDays === undefined || policy.maxAgeDays <= 0)
      ) {
        throw new ConfigurationError('maxAgeDays must be a positive number when enableMaxAge is true.');
      }

      // Validate minimum password age configuration
      if (
        policy &&
        policy.enableMinAge &&
        (policy.minAgeDays === null || policy.minAgeDays === undefined || policy.minAgeDays <= 0)
      ) {
        throw new ConfigurationError('minAgeDays must be a positive number when enableMinAge is true.');
      }

      const tenantBody: FusionAuthTenantBody = {
        tenant: {
          name: tenantName,
          ...(policy && {
            passwordValidationRules: {
              minLength: policy.minLength,
              maxLength: policy.maxLength,
              requireMixedCase: policy.requireUppercase && policy.requireLowercase,
              requireNonAlpha: Boolean(policy.requireSpecialChar),
              requireNumber: Boolean(policy.requireNumber),
              rememberPreviousPasswords: {
                enabled: Boolean(policy.enforceHistory),
                count: policy.enforceHistory ? policy.historyCount! : 0,
              },
              validateOnLogin: false,
            },
            maximumPasswordAge: {
              enabled: Boolean(policy.enableMaxAge),
              days: policy.maxAgeDays!,
            },
            minimumPasswordAge: {
              enabled: Boolean(policy.enableMinAge),
              seconds: Math.floor(policy.minAgeDays! * 24 * 60 * 60),
            },
            requireChangePasswordOnFirstLogin: policy.requireChangeOnFirstLogin,
          }),
        },
      };

      const response = await fetch(`${this.config.baseUrl}/api/tenant`, {
        method: 'POST',
        headers: {
          Authorization: this.config.superKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(tenantBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Failed to create tenant in FusionAuth. Status: ${response.status}`;
        try {
          const errorData = JSON.parse(errorText);
          if (errorData.fieldErrors !== null && errorData.fieldErrors !== undefined) {
            errorMessage += ` - Field errors: ${JSON.stringify(errorData.fieldErrors)}`;
          } else if (errorData.generalErrors !== null && errorData.generalErrors !== undefined) {
            errorMessage += ` - Errors: ${JSON.stringify(errorData.generalErrors)}`;
          }
        } catch {
          errorMessage += ` - ${errorText}`;
        }
        throw new ConfigurationError(errorMessage);
      }

      const data = await response.json();

      return {
        tenantId: new UUID(data.tenant.id),
        tenantName: data.tenant.name,
      };
    } catch (error) {
      if (error instanceof ConfigurationError) {
        throw error;
      }
      throw new UnauthorizedError(
        `Failed to create external auth tenant: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  // Sends an account re-enabled notification email via FusionAuth template
  async sendAccountStatusEmail(userId: UUID, status: boolean): Promise<void> {
    const templateId = status ? this.config.accountReenabledTemplateId : this.config.accountDisabledTemplateId;
    if (typeof templateId === 'string' && templateId.trim() !== '') {
      try {
        const emailRes = await fetch(`${this.config.baseUrl}/api/email/send/${templateId}`, {
          method: 'POST',
          headers: {
            Authorization: this.config.apiKey!,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ userIds: [userId.attributes.value] }),
        });
        if (!emailRes.ok) {
          const errText = await emailRes.text();
          throw new ConfigurationError(
            `Failed to send account status email from FusionAuth: ${emailRes.status} - ${errText}`,
          );
        }
        return Promise.resolve();
      } catch (err) {
        console.error(`FusionAuth account ${status ? 're-enabled' : 'disabled'} email error:`, err);
        if (err instanceof ConfigurationError) {
          throw err;
        }
        throw new ConfigurationError(`Failed to send account ${status ? 're-enabled' : 'disabled'} email`);
      }
    }
  }

  async deleteExternalTenant(tenantId: UUID): Promise<void> {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/tenant/${tenantId.attributes.value}`, {
        method: 'DELETE',
        headers: {
          Authorization: this.config.superKey,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new UnauthorizedError(
          `Failed to delete tenant from FusionAuth. Status: ${response.status} - ${errorText}`,
        );
      }

      return Promise.resolve();
    } catch {
      throw new UnauthorizedError('Failed to delete external auth tenant');
    }
  }

  async sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void> {
    const templateId = this.config.magicLoginTemplateId;
    if (templateId === null || templateId === undefined || templateId === '') {
      throw new ConfigurationError('Magic login template ID is not configured');
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: this.config.apiKey!,
    };
    try {
      const response = await fetch(`${this.config.baseUrl}/api/email/send/${templateId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userIds: [authId],
          requestData: {
            firstName,
            lastName,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unable to read response');
        console.error(`Magic login email send failed for authId ${authId}: HTTP ${response.status} - ${errorText}`);
        throw new ConfigurationError(
          `Failed to send magic login email from FusionAuth: ${response.status} - ${errorText}`,
        );
      }
    } catch (error) {
      // Re-throw if it's already one of our custom error types
      if (error instanceof ConfigurationError) {
        throw error;
      }
      // For other errors (network issues, etc.), log and wrap
      console.error(`Error sending magic login email`, error);
      throw new ConfigurationError('Failed to send magic login email');
    }
  }
}
