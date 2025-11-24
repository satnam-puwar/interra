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
  ExternalTenantCreatePayload,
  ExternalTenantUpdatePayload,
  ExternalTenantPasswordPolicy,
  ExternalAuthPasswordPolicy,
  GetUserActionsPayload,
  GetUserActionsResponse,
  UnlockAccountPayload,
  CreateUserActionPayload,
  CreateUserActionResponse,
  UpdateFailedAuthConfigPayload,
} from '@domain/interfaces';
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
        let errorMessage = `Password change failed (${response.status})`;

        // Parse error response to extract error messages from FusionAuth
        try {
          const errorData = JSON.parse(errorText) as {
            fieldErrors?: Record<string, unknown>;
            generalErrors?: string[];
            message?: string;
          };

          // Helper function to extract string messages from nested error structures
          const extractErrorMessages = (error: unknown): string[] => {
            if (typeof error === 'string') {
              return [error];
            }
            if (Array.isArray(error)) {
              return error.flatMap(extractErrorMessages);
            }
            if (error != null && typeof error === 'object') {
              const errorObj = error as Record<string, unknown>;
              // Try common error message fields
              if (typeof errorObj.message === 'string') {
                return [errorObj.message];
              }
              if (typeof errorObj.error === 'string') {
                return [errorObj.error];
              }
              if (typeof errorObj.code === 'string') {
                return [errorObj.code];
              }
              // If it's an object with nested structure, recursively extract
              return Object.values(errorObj).flatMap(extractErrorMessages);
            }
            return [];
          };

          if (errorData.fieldErrors != null && Object.keys(errorData.fieldErrors).length > 0) {
            const fieldErrorMessages = Object.entries(errorData.fieldErrors)
              .map(([field, errors]) => {
                const messages = extractErrorMessages(errors);
                return messages.length > 0 ? `${field}: ${messages.join(', ')}` : `${field}: validation error`;
              })
              .filter(msg => msg.length > 0)
              .join('; ');
            errorMessage = fieldErrorMessages ? `${fieldErrorMessages}` : 'Invalid password';
          } else if (errorData.generalErrors != null && errorData.generalErrors.length > 0) {
            errorMessage = errorData.generalErrors.join(', ');
          } else if (errorData.message != null && errorData.message.trim() !== '') {
            errorMessage = errorData.message;
          } else if (errorText) {
            errorMessage = errorText;
          }
        } catch {
          // If parsing fails, use the raw error text if available
          if (errorText) {
            errorMessage = errorText;
          }
        }

        // Use appropriate error types based on HTTP status, but pass through the original error message
        if (response.status === 401 || response.status === 403) {
          throw new UnauthorizedError(errorMessage);
        }
        if (response.status === 400) {
          throw new BadValueError(errorMessage);
        }
        if (response.status === 404) {
          throw new NotFoundError(errorMessage);
        }
        if (response.status === 422) {
          throw new UnprocessableEntityError(errorMessage);
        }

        // For other errors, use UnprocessableEntityError
        throw new UnprocessableEntityError(errorMessage);
      }
    } catch (e) {
      // Re-throw specific errors as-is
      if (
        e instanceof ConfigurationError ||
        e instanceof BadValueError ||
        e instanceof UnauthorizedError ||
        e instanceof UnprocessableEntityError ||
        e instanceof NotFoundError
      ) {
        throw e;
      }

      // Handle timeout errors
      if (e instanceof Error && e.name === 'AbortError') {
        throw new UnprocessableEntityError('Password change failed: request timeout');
      }

      // For unexpected errors, wrap appropriately
      console.error('Password change request failed:', e);
      throw new UnprocessableEntityError(
        e instanceof Error ? e.message : 'Password change failed due to an unexpected error',
      );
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
  private mapPasswordPolicyToFusionAuth(policy: ExternalTenantPasswordPolicy): ExternalAuthPasswordPolicy {
    // Ensure maxLength is always greater than minLength as required by FusionAuth
    const { maxLength: providedMaxLength, minLength } = policy;
    let maxLength: number;

    if (providedMaxLength != null && providedMaxLength > 0) {
      // If maxLength is provided, validate it's greater than minLength
      if (providedMaxLength <= minLength) {
        throw new BadValueError('Password maximum length must be greater than minimum length');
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
        requireMixedCase: Boolean(policy.requireUppercase === true || policy.requireLowercase === true),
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
    policy?: ExternalTenantPasswordPolicy,
  ): Promise<AuthTenantResponseData> {
    try {
      const tenantData: ExternalTenantCreatePayload = {
        tenant: {
          name: tenantName,
        },
      };

      if (policy !== undefined) {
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

  async updateExternalTenantPasswordPolicy(tenantId: UUID, policy: ExternalTenantPasswordPolicy): Promise<void> {
    if (typeof this.config.superKey !== 'string' || this.config.superKey.trim() === '') {
      throw new ConfigurationError('FusionAuth super key is not configured or is invalid');
    }

    try {
      const mappedPolicy = this.mapPasswordPolicyToFusionAuth(policy);

      const updateBody: ExternalTenantUpdatePayload = {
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
          throw new UnauthorizedError('Unauthorized to update tenant password policy');
        }
        if (response.status === 404) {
          throw new NotFoundError('Tenant password policy not found');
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

  async getUserActions(payload: GetUserActionsPayload): Promise<GetUserActionsResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new ConfigurationError('API key is not configured or is invalid');
    }

    try {
      const queryParams = new URLSearchParams({
        userId: payload.authId.attributes.value,
        active: 'true',
        preventingLogin: 'true',
      }).toString();

      const getActionsResponse = await fetch(`${this.config.baseUrl}/api/user/action?${queryParams}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': payload.tenantExternalAuthId,
          Authorization: this.config.apiKey,
        },
      });

      if (getActionsResponse.status === 401) {
        const error = await getActionsResponse.text();
        throw new UnauthorizedError(`Failed to get user action: ${getActionsResponse.status} ${error}`);
      }
      if (getActionsResponse.status === 500) {
        const error = await getActionsResponse.text();
        throw new NotFoundError(`Failed to get user action: ${getActionsResponse.status} ${error}`);
      }
      if (getActionsResponse.status !== 200) {
        const error = await getActionsResponse.text();
        throw new NotFoundError(`Failed to get user action: ${getActionsResponse.status} ${error}`);
      }

      const { actions } = await getActionsResponse.json();
      return {
        actions: actions ?? [],
      };
    } catch (error) {
      if (error instanceof UnauthorizedError || error instanceof ConfigurationError) {
        throw error;
      }
      throw new NotFoundError(`Failed to get user actions: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async unlockAccount(payload: UnlockAccountPayload): Promise<void> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new ConfigurationError('API key is not configured or is invalid');
    }

    try {
      // Deactivate the preventingLogin action (unlock the account)
      const unlockPayload = {
        action: {
          actionerUserId: payload.authId.attributes.value,
        },
      };

      const deleteActionResponse = await fetch(`${this.config.baseUrl}/api/user/action/${payload.actionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-FusionAuth-TenantId': payload.tenantExternalAuthId,
          Authorization: this.config.apiKey,
        },
        body: JSON.stringify(unlockPayload),
      });

      if (deleteActionResponse.status === 401) {
        const error = await deleteActionResponse.text();
        throw new UnauthorizedError(`Failed to deactivate user action: ${deleteActionResponse.status} ${error}`);
      }
      if (deleteActionResponse.status === 500) {
        const error = await deleteActionResponse.text();
        throw new Error(`Failed to deactivate user action: ${deleteActionResponse.status} ${error}`);
      }
      if (deleteActionResponse.status !== 200) {
        const error = await deleteActionResponse.text();
        throw new Error(`Failed to deactivate user action: ${deleteActionResponse.status} ${error}`);
      }
    } catch (error) {
      if (error instanceof UnauthorizedError || error instanceof ConfigurationError) {
        throw error;
      }
      throw new Error(`Failed to unlock account: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async createUserAction(payload: CreateUserActionPayload): Promise<CreateUserActionResponse> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new ConfigurationError('API key is not configured or is invalid');
    }

    const requestPayload = {
      userAction: {
        name: payload.name,
        description: payload.description,
        allowManualApplication: payload.allowManualApplication,
        preventLogin: payload.preventLogin,
        temporal: payload.temporal,
        userEmailingEnabled: payload.userEmailingEnabled,
        cancelEmailTemplateId: payload.cancelEmailTemplateId,
        endEmailTemplateId: payload.endEmailTemplateId,
        modifyEmailTemplateId: payload.modifyEmailTemplateId,
        startEmailTemplateId: payload.startEmailTemplateId,
      },
    };

    const response = await fetch(`${this.config.baseUrl}/api/user-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FusionAuth-TenantId': payload.tenantExternalAuthId,
        Authorization: this.config.apiKey,
      },
      body: JSON.stringify(requestPayload),
    });

    if (response.status === 401) {
      const error = await response.text();
      throw new UnauthorizedError(`Failed to create user action: ${response.status} ${error}`);
    }
    if (response.status === 400 || response.status === 422) {
      const error = await response.text();
      throw new BadValueError(`Failed to create user action: ${response.status} ${error}`);
    }
    if (response.status !== 200) {
      const error = await response.text();
      throw new UnprocessableEntityError(`Failed to create user action: ${response.status} ${error}`);
    }

    const { userAction } = await response.json();
    return { userActionId: userAction.id };
  }

  async updateFailedAuthConfig(payload: UpdateFailedAuthConfigPayload): Promise<void> {
    if (typeof this.config.apiKey !== 'string' || this.config.apiKey.trim() === '') {
      throw new ConfigurationError('API key is not configured or is invalid');
    }

    const requestPayload = {
      tenant: {
        failedAuthenticationConfiguration: {
          userActionId: payload.userActionId,
          emailUser: true,
          actionDuration: payload.lockDuration,
          actionDurationUnit: payload.lockDurationUnit,
          tooManyAttempts: payload.maxFailedAttempts,
        },
      },
    };

    const response = await fetch(`${this.config.baseUrl}/api/tenant/${payload.tenantExternalAuthId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.config.apiKey,
      },
      body: JSON.stringify(requestPayload),
    });

    if (response.status === 401) {
      const error = await response.text();
      throw new UnauthorizedError(`Failed to update failed auth config: ${response.status} ${error}`);
    }
    if (response.status === 400 || response.status === 422) {
      const error = await response.text();
      throw new BadValueError(`Failed to update failed auth config: ${response.status} ${error}`);
    }
    if (response.status === 404) {
      const error = await response.text();
      throw new NotFoundError(`Failed to update failed auth config: ${response.status} ${error}`);
    }
    if (response.status !== 200) {
      const error = await response.text();
      throw new UnprocessableEntityError(`Failed to update failed auth config: ${response.status} ${error}`);
    }
  }
}
