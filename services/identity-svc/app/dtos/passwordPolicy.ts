import type { PasswordPolicy } from '@domain/entities/password-policy';

export interface PasswordPolicyDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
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
  };
}

export function transformPasswordPolicyToDTO(payload: PasswordPolicy): PasswordPolicyDTO {
  return {
    id: payload.id.attributes.value,
    createdAt: payload.createdAt.toISOString(),
    updatedAt: payload.updatedAt.toISOString(),
    createdBy: payload.createdBy.attributes.value,
    updatedBy: payload.updatedBy.attributes.value,
    attributes: {
      tenantId: payload.attributes.tenantId,
      minLength: payload.attributes.minLength,
      maxLength: payload.attributes.maxLength,
      requireUppercase: payload.attributes.requireUppercase,
      requireLowercase: payload.attributes.requireLowercase,
      requireNumber: payload.attributes.requireNumber,
      requireSpecialChar: payload.attributes.requireSpecialChar,
      enforceHistory: payload.attributes.enforceHistory,
      historyCount: payload.attributes.historyCount,
      enableMaxAge: payload.attributes.enableMaxAge,
      maxAgeDays: payload.attributes.maxAgeDays,
      enableMinAge: payload.attributes.enableMinAge,
      minAgeDays: payload.attributes.minAgeDays,
      requireChangeOnFirstLogin: payload.attributes.requireChangeOnFirstLogin,
    },
  };
}
