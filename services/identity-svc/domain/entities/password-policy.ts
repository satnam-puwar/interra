import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface HistoryPolicy {
  enabled: boolean;
  count: number | undefined;
}

export interface MaxAgePolicy {
  enabled: boolean;
  days: number | undefined;
}

export interface MinAgePolicy {
  enabled: boolean;
  days: number | undefined;
}

export interface PasswordAttributes {
  tenantId: string;
  minLength: number;
  maxLength: number | undefined;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  history: HistoryPolicy;
  maxAge: MaxAgePolicy;
  minAge: MinAgePolicy;
  requireChangeOnFirstLogin: boolean;
}

export class PasswordPolicy extends Entity<PasswordAttributes> {
  static create(attributes: PasswordAttributes, createdBy: UUID, updatedBy: UUID): PasswordPolicy {
    return new PasswordPolicy(
      {
        tenantId: attributes.tenantId,
        minLength: attributes.minLength,
        maxLength: attributes.maxLength,
        requireUppercase: attributes.requireUppercase,
        requireLowercase: attributes.requireLowercase,
        requireNumber: attributes.requireNumber,
        requireSpecialChar: attributes.requireSpecialChar,
        history: attributes.history,
        maxAge: attributes.maxAge,
        minAge: attributes.minAge,
        requireChangeOnFirstLogin: attributes.requireChangeOnFirstLogin,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
