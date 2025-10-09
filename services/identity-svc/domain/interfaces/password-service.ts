// domain/interfaces/password-service.ts
import type { PasswordPolicy } from '@domain/entities/password-policy';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreatePasswordPolicyPayload {
  id: string;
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

export interface IPasswordPolicyService {
  createPasswordPolicy(
    payload: CreatePasswordPolicyPayload,
    principal: Principal,
    tenantId: UUID,
  ): Promise<PasswordPolicy>;
  getPasswordPoliciesByTenantId(
    tenantId: UUID,
    principal: Principal,
  ): Promise<PasswordPolicy | null>;
}
