import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ForgetPasswordPayload } from './oauth2-service';
import type { PasswordPolicyAttributesWithoutTenant } from '@domain/entities/password-policy';

export interface AuthUser {
  authId: string;
  email: string;
  phoneNumber: string;
  username: string;
}

export interface AuthResponse {
  sub: string;
  email: string;
  phone_number: string;
  preferred_username: string;
}

export interface AuthUrlResponse {
  authUrl: string;
}

export interface ExchangeCodeResponse {
  accessToken: string;
  idToken: string;
  userId: string;
  scope: string;
  tokenType: string;
}

export interface AuthUserData {
  sub: string;
  email: string;
  emailVerified: boolean;
  givenName?: string;
  familyName?: string;
  preferredUsername?: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface AuthUserCreatePayloadData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  tenantId: UUID;
}

export interface Oauth2CreateResponseData {
  authId: UUID;
  email: string;
}

export interface AuthTenantResponseData {
  tenantId: UUID;
  tenantName: string;
}

export interface ChangePasswordPayload {
  authId: UUID;
  loginId: string;
  currentPassword: string;
  newPassword: string;
}

/**
 * External auth tenant request body structure for creating a new tenant with password policies.
 * This interface defines the shape of the payload sent to the external auth provider's tenant creation API.
 */
export interface ExternalAuthTenantBody {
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

export interface IOauth2Repository {
  getAuthUrl(state: string): Promise<AuthUrlResponse>;
  getLogoutUrl(): string;
  exchangeCodeForTokens(code: string): Promise<ExchangeCodeResponse>;
  decodeIdToken(idToken: string): Promise<AuthUserData>;
  createAuthExternalUser(payload: AuthUserCreatePayloadData): Promise<Oauth2CreateResponseData>;
  updateAuthExternalUserEmail(authId: UUID, email: string): Promise<void>;
  deleteAuthExternalUser(authId: UUID): Promise<void>;
  createAuthExternalStaff(payload: AuthUserCreatePayloadData): Promise<Oauth2CreateResponseData>;
  sendForgotPasswordUrl(payload: ForgetPasswordPayload): Promise<void>;
  verifyUserPassword(loginId: string, password: string): Promise<boolean>;
  changeUserPassword(payload: ChangePasswordPayload): Promise<void>;
  createExternalTenant(
    tenantName: string,
    passwordPolicy?: PasswordPolicyAttributesWithoutTenant,
  ): Promise<AuthTenantResponseData>;
  sendAccountStatusEmail(userId: UUID, status: boolean): Promise<void>;
  deleteExternalTenant(tenantId: UUID): Promise<void>;
  sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void>;
}
