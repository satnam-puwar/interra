import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ForgetPasswordPayload } from './oauth2-service';
import type { PasswordAttributes } from '@domain/entities/password-policy';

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
    policy?: Omit<PasswordAttributes, 'tenantId'>,
  ): Promise<AuthTenantResponseData>;
  updateExternalTenantPasswordPolicy(tenantId: UUID, policy: Omit<PasswordAttributes, 'tenantId'>): Promise<void>;
  sendAccountStatusEmail(userId: UUID, status: boolean): Promise<void>;
  deleteExternalTenant(tenantId: UUID): Promise<void>;
  sendMagicLoginEmail(authId: string, firstName: string, lastName: string): Promise<void>;
}
