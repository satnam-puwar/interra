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
import type { PasswordAttributes } from '@domain/entities/password-policy';
import jwt from 'jsonwebtoken';
import {
  ConfigurationError,
  UnauthorizedError,
  BadValueError,
  UnprocessableEntityError,
  NotFoundError,
} from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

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
        throw new Error(`HTTP error! status: ${response.status}`);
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
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      return {
        authId: new UUID(data.user.id),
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
      const response = await fetch(`${this.config.baseUrl}/api/user/${authId.attributes.value}?hardDelete=true`, {
        method: 'DELETE',
        headers: {
          Authorization: this.config.apiKey!,
          'Content-Type': 'application/json',
        },
      });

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
        throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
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
        throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
      }
      return Promise.resolve();
    } catch (err) {
      console.error('FusionAuth forgot password error:', err);
      throw new Error('Failed to send forgot password email');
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
        throw new Error(`Password change failed (${response.status}): ${errorText}`);
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        throw new Error('Password change failed: timeout');
      }
      console.error('Password change request failed:', e);
      throw new Error(e instanceof Error ? e.message : 'Password change failed');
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

  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  private mapPasswordPolicyToFusionAuth(policy: Omit<PasswordAttributes, 'tenantId'>): {
    passwordValidationRules: {
      minLength: number;
      maxLength: number;
      requireMixedCase: boolean;
      requireNonAlpha: boolean;
      requireNumber: boolean;
      rememberPreviousPasswords: {
        enabled: boolean;
        count: number;
      };
    };
    maximumPasswordAge: {
      enabled: boolean;
      days: number;
    };
    minimumPasswordAge: {
      enabled: boolean;
      seconds: number;
    };
    requireChangePasswordOnFirstLogin: boolean;
  } {
    // Ensure maxLength is always greater than minLength as required by FusionAuth
    const { maxLength: providedMaxLength, minLength } = policy;
    let maxLength: number;

    if (providedMaxLength != null && providedMaxLength > 0) {
      // If maxLength is provided, validate it's greater than minLength
      if (providedMaxLength <= minLength) {
        throw new BadValueError(
          `Password maxLength (${providedMaxLength}) must be greater than minLength (${minLength})`,
        );
      }
      maxLength = providedMaxLength;
    } else {
      // If maxLength is not provided, use a safe default that's greater than minLength
      // Use 256 as a reasonable upper limit, but ensure it's > minLength
      maxLength = Math.max(minLength + 1, 256);
    }

    return {
      passwordValidationRules: {
        minLength,
        maxLength,
        requireMixedCase: Boolean(policy.requireUppercase || policy.requireLowercase),
        requireNonAlpha: Boolean(policy.requireSpecialChar),
        requireNumber: Boolean(policy.requireNumber),
        rememberPreviousPasswords: {
          enabled: Boolean(policy.enforceHistory),
          count: policy.historyCount ?? 0,
        },
      },
      maximumPasswordAge: {
        enabled: Boolean(policy.enableMaxAge),
        days: policy.maxAgeDays ?? 0,
      },
      minimumPasswordAge: {
        enabled: Boolean(policy.enableMinAge),
        seconds: policy.minAgeDays != null ? Math.floor(policy.minAgeDays * 24 * 60 * 60) : 0,
      },
      requireChangePasswordOnFirstLogin: Boolean(policy.requireChangeOnFirstLogin),
    };
  }

  async createExternalTenant(
    tenantName: string,
    policy?: Omit<PasswordAttributes, 'tenantId'>,
  ): Promise<AuthTenantResponseData> {
    try {
      interface FusionAuthTenantBody {
        tenant: {
          name: string;
          passwordValidationRules?: {
            minLength: number;
            maxLength: number;
            requireMixedCase: boolean;
            requireNonAlpha: boolean;
            requireNumber: boolean;
            rememberPreviousPasswords: {
              enabled: boolean;
              count: number;
            };
            validateOnLogin?: boolean;
          };
          maximumPasswordAge?: {
            enabled: boolean;
            days: number;
          };
          minimumPasswordAge?: {
            enabled: boolean;
            seconds: number;
          };
          requireChangePasswordOnFirstLogin?: boolean;
        };
      }

      const tenantData: FusionAuthTenantBody = {
        tenant: {
          name: tenantName,
        },
      };

      if (policy) {
        const mappedPolicy = this.mapPasswordPolicyToFusionAuth(policy);
        tenantData.tenant.passwordValidationRules = mappedPolicy.passwordValidationRules;
        tenantData.tenant.maximumPasswordAge = mappedPolicy.maximumPasswordAge;
        tenantData.tenant.minimumPasswordAge = mappedPolicy.minimumPasswordAge;
        tenantData.tenant.requireChangePasswordOnFirstLogin = mappedPolicy.requireChangePasswordOnFirstLogin;
      }

      const response = await fetch(`${this.config.baseUrl}/api/tenant`, {
        method: 'POST',
        headers: {
          Authorization: this.config.superKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(tenantData),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      return {
        tenantId: new UUID(data.tenant.id),
        tenantName: data.tenant.name,
      };
    } catch (error) {
      throw new UnauthorizedError(
        `Failed to create external auth tenant: ${error instanceof Error ? error.message : ''}`,
      );
    }
  }

  async updateExternalTenantPasswordPolicy(
    tenantId: UUID,
    policy: Omit<PasswordAttributes, 'tenantId'>,
  ): Promise<void> {
    if (typeof this.config.superKey !== 'string' || this.config.superKey.trim() === '') {
      throw new ConfigurationError('FusionAuth super key is not configured or is invalid');
    }

    try {
      const mappedPolicy = this.mapPasswordPolicyToFusionAuth(policy);

      interface FusionAuthTenantUpdateBody {
        tenant: {
          passwordValidationRules: {
            minLength: number;
            maxLength: number;
            requireMixedCase: boolean;
            requireNonAlpha: boolean;
            requireNumber: boolean;
            rememberPreviousPasswords: {
              enabled: boolean;
              count: number;
            };
            validateOnLogin?: boolean;
          };
          maximumPasswordAge: {
            enabled: boolean;
            days: number;
          };
          minimumPasswordAge: {
            enabled: boolean;
            seconds: number;
          };
          requireChangePasswordOnFirstLogin: boolean;
        };
      }

      const updateBody: FusionAuthTenantUpdateBody = {
        tenant: {
          passwordValidationRules: mappedPolicy.passwordValidationRules,
          maximumPasswordAge: mappedPolicy.maximumPasswordAge,
          minimumPasswordAge: mappedPolicy.minimumPasswordAge,
          requireChangePasswordOnFirstLogin: mappedPolicy.requireChangePasswordOnFirstLogin,
        },
      };

      const response = await fetch(`${this.config.baseUrl}/api/tenant/${tenantId.attributes.value}`, {
        method: 'PATCH',
        headers: {
          Authorization: this.config.superKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Failed to update FusionAuth tenant password policy (${response.status})`;

        try {
          const errorData = JSON.parse(errorText) as {
            fieldErrors?: Record<string, unknown>;
            generalErrors?: string[];
            message?: string;
          };
          if (errorData.fieldErrors != null) {
            errorMessage = `Invalid password policy configuration: ${JSON.stringify(errorData.fieldErrors)}`;
          } else if (errorData.generalErrors != null && errorData.generalErrors.length > 0) {
            errorMessage = `FusionAuth error: ${errorData.generalErrors.join(', ')}`;
          } else if (errorData.message != null && errorData.message.trim() !== '') {
            errorMessage = `FusionAuth error: ${errorData.message}`;
          }
        } catch {
          // If parsing fails, use the raw error text
          if (errorText) {
            errorMessage = `${errorMessage}: ${errorText}`;
          }
        }

        // Use specific error types based on HTTP status
        if (response.status === 400) {
          throw new BadValueError(errorMessage);
        }
        if (response.status === 401 || response.status === 403) {
          throw new UnauthorizedError('Unauthorized to update tenant password policy in FusionAuth');
        }
        if (response.status === 404) {
          throw new NotFoundError(`Tenant with id ${tenantId.attributes.value} not found in FusionAuth`);
        }
        if (response.status === 422) {
          throw new UnprocessableEntityError(errorMessage);
        }

        // For other errors, throw UnprocessableEntityError as it's likely a validation or business rule issue
        throw new UnprocessableEntityError(errorMessage);
      }
    } catch (error) {
      // Re-throw specific errors as-is
      if (
        error instanceof ConfigurationError ||
        error instanceof BadValueError ||
        error instanceof UnauthorizedError ||
        error instanceof UnprocessableEntityError ||
        error instanceof NotFoundError
      ) {
        throw error;
      }

      // For unexpected errors, wrap in UnprocessableEntityError
      throw new UnprocessableEntityError(
        `Failed to update FusionAuth tenant password policy: ${error instanceof Error ? error.message : 'Unknown error'}`,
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
          throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
        }
        return Promise.resolve();
      } catch (err) {
        console.error(`FusionAuth account ${status ? 're-enabled' : 'disabled'} email error:`, err);
        throw new Error(`Failed to send account ${status ? 're-enabled' : 'disabled'} email`);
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
        throw new Error(`Could not delete tenant! status: ${response.status}`);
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
        throw new Error('Failed to send magic login email');
      }
    } catch (error) {
      // Re-throw if it's already one of our custom error types
      if (error instanceof ConfigurationError) {
        throw error;
      }
      // For other errors (network issues, etc.), log and wrap
      console.error(`Error sending magic login email`, error);
      throw new Error('Failed to send magic login email');
    }
  }
}
