import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy';
import type { Principal } from '@intterra/authz';

export interface UpdateDefaultPasswordPolicyPayload {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  history: {
    enabled: boolean;
    count?: number | null;
  };
  maxAge: {
    enabled: boolean;
    days?: number | null;
  };
  minAge: {
    enabled: boolean;
    days?: number | null;
  };
  requireChangeOnFirstLogin: boolean;
}

export interface IDefaultPasswordPolicyService {
  getDefaultPasswordPolicy(principal: Principal): Promise<DefaultPasswordPolicy>;
  updateDefaultPasswordPolicy(
    payload: UpdateDefaultPasswordPolicyPayload,
    principal: Principal,
  ): Promise<DefaultPasswordPolicy>;
}
