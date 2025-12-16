import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ForgetPasswordPayload } from './oauth2-service';

export type ExternalTenantPasswordPolicy = {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  enforceHistory: boolean;
  historyCount: number | undefined;
  enableMaxAge: boolean;
  maxAgeDays: number | undefined;
  enableMinAge: boolean;
  minAgeDays: number | undefined;
  requireChangeOnFirstLogin: boolean;
};

/**
 * External auth password policy format used in API requests.
 * This represents the password policy structure expected by the external auth provider's API.
 */
export type ExternalAuthPasswordPolicy = {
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
};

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
  tenantId: string;
}

export interface Oauth2CreateResponseData {
  authId: UUID;
  email: string;
}

export interface AuthTenantResponseData {
  tenantId: string;
  tenantName: string;
}

export interface ChangePasswordPayload {
  authId: UUID;
  loginId: string;
  currentPassword: string;
  newPassword: string;
}

export interface ExternalTenantCreatePayload {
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

export interface ExternalTenantUpdatePayload {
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

export interface UnlockAccountPayload {
  authId: UUID; // User ID to unlock
  actionerAuthId: UUID; // The admin/principal performing the unlock
  tenantExternalAuthId: string;
  userActionId: string; // The user action ID to identify the lock action
}

export interface GetUserActionsPayload {
  authId: UUID;
  tenantExternalAuthId: string;
}

export interface UserActionInstance {
  id: string; // Action instance ID (used for DELETE)
  actioneeUserId: string; // User the action is applied to
  actionerUserId: string; // User who applied the action
  userActionId: string; // Action definition ID
  active: boolean;
  preventLogin: boolean;
  expiry?: number;
  comment?: string;
}

export interface GetUserActionsResponse {
  actions: UserActionInstance[];
}

export interface UpdateFailedAuthConfigPayload {
  tenantExternalAuthId: string;
  userActionId: string;
  lockConfiguration: {
    duration: number;
    durationUnit: 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
  };
  maxFailedAttempts: number;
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
  changeUserPassword(payload: ChangePasswordPayload): Promise<void>;
  createExternalTenant(tenantName: string, policy?: ExternalTenantPasswordPolicy): Promise<AuthTenantResponseData>;
  updateExternalTenantPasswordPolicy(externalTenantId: string, policy: ExternalTenantPasswordPolicy): Promise<void>;
  sendAccountStatusEmail(userId: UUID, status: boolean): Promise<void>;
  deleteExternalTenant(externalTenantId: string): Promise<void>;
  sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void>;
  getUserActions(payload: GetUserActionsPayload): Promise<GetUserActionsResponse>;
  unlockAccount(payload: UnlockAccountPayload): Promise<void>;
  updateFailedAuthConfig(payload: UpdateFailedAuthConfigPayload): Promise<void>;
}
