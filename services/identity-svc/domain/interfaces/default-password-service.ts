import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import type { Principal } from '@intterra/authz';

export type HistoryPolicy = { enabled: false; count?: never } | { enabled: true; count: number };

export type MaxAgePolicy = { enabled: false; days?: never } | { enabled: true; days: number };

export type MinAgePolicy = { enabled: false; days?: never } | { enabled: true; days: number };

export interface UpdateDefaultPasswordPolicyPayload {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  history: HistoryPolicy;
  maxAge: MaxAgePolicy;
  minAge: MinAgePolicy;
  requireChangeOnFirstLogin: boolean;
}

export interface IDefaultPasswordPolicyService {
  getDefaultPasswordPolicy(principal: Principal): Promise<DefaultPasswordPolicy | null>;
  updateDefaultPasswordPolicy(
    payload: UpdateDefaultPasswordPolicyPayload,
    principal: Principal,
  ): Promise<DefaultPasswordPolicy>;
}
