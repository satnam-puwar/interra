import type { PasswordPolicy } from '@domain/entities/password-policy';

export interface PasswordPolicyDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    minLength: number;
    maxLength: number | undefined;
    requireUppercase: boolean;
    requireLowercase: boolean;
    requireNumber: boolean;
    requireSpecialChar: boolean;
    history: {
      enabled: boolean;
      count: number | undefined;
    };
    maxAge: {
      enabled: boolean;
      days: number | undefined;
    };
    minAge: {
      enabled: boolean;
      days: number | undefined;
    };
    requireChangeOnFirstLogin: boolean;
    id: string;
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
      minLength: payload.attributes.minLength,
      maxLength: payload.attributes.maxLength,
      requireUppercase: payload.attributes.requireUppercase,
      requireLowercase: payload.attributes.requireLowercase,
      requireNumber: payload.attributes.requireNumber,
      requireSpecialChar: payload.attributes.requireSpecialChar,
      history: {
        enabled: payload.attributes.enforceHistory,
        count: payload.attributes.historyCount,
      },
      maxAge: {
        enabled: payload.attributes.enableMaxAge,
        days: payload.attributes.maxAgeDays,
      },
      minAge: {
        enabled: payload.attributes.enableMinAge,
        days: payload.attributes.minAgeDays,
      },
      requireChangeOnFirstLogin: payload.attributes.requireChangeOnFirstLogin,
      id: payload.id.attributes.value,
    },
  };
}
