// domain/interfaces/user-service.ts

import type { PasswordPolicy } from '@domain/entities/password-policy';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreatePasswordPolicyPayload {
  tenantId: string;
  minLength: number;
  maxLength: number;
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
}

export interface UpdatePasswordPolicyPayload {
  minLength: number;
  maxLength: number;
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
}

export interface IPasswordPolicyService {
  createPasswordPolicy(
    payload: CreatePasswordPolicyPayload,
    userId: UUID,
    tenantId: UUID,
  ): Promise<PasswordPolicy>;
  getPasswordPoliciesByTenantId(tenantId: UUID, userId: UUID): Promise<PasswordPolicy | null>;

  // getPasswordPolicyById(id: UUID, userId: UUID): Promise<PasswordPolicy | null>;
  // updatePasswordPolicy(
  //   id: UUID,
  //   updates: UpdatePasswordPolicyPayload,
  //   userId: UUID,
  // ): Promise<PasswordPolicy>;
}
