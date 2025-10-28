import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';

export interface DefaultPasswordPolicyDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    minLength: number;
    maxLength: number;
    requireUppercase: boolean;
    requireLowercase: boolean;
    requireNumber: boolean;
    requireSpecialChar: boolean;
    history: {
      enabled: boolean;
      count?: number;
    };
    maxAge: {
      enabled: boolean;
      days?: number;
    };
    minAge: {
      enabled: boolean;
      days?: number;
    };
    requireChangeOnFirstLogin: boolean;
  };
}

export function transformDefaultPasswordPolicyToDTO(
  payload: DefaultPasswordPolicy,
): DefaultPasswordPolicyDTO {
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
        ...(payload.attributes.historyCount != null && { count: payload.attributes.historyCount }),
      },
      maxAge: {
        enabled: payload.attributes.enableMaxAge,
        ...(payload.attributes.maxAgeDays != null && { days: payload.attributes.maxAgeDays }),
      },
      minAge: {
        enabled: payload.attributes.enableMinAge,
        ...(payload.attributes.minAgeDays != null && { days: payload.attributes.minAgeDays }),
      },
      requireChangeOnFirstLogin: payload.attributes.requireChangeOnFirstLogin,
    },
  };
}
