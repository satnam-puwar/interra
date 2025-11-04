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
      // Entity structure matches DTO structure - no transformation needed
      history: payload.attributes.history.enabled
        ? { enabled: true, count: payload.attributes.history.count }
        : { enabled: false },
      maxAge: payload.attributes.maxAge.enabled
        ? { enabled: true, days: payload.attributes.maxAge.days }
        : { enabled: false },
      minAge: payload.attributes.minAge.enabled
        ? { enabled: true, days: payload.attributes.minAge.days }
        : { enabled: false },
      requireChangeOnFirstLogin: payload.attributes.requireChangeOnFirstLogin,
    },
  };
}
