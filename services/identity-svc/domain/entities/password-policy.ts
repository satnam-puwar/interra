import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PasswordAttributes {
  tenantId: string;
  minLength: number;
  maxLength: number | null;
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

/**
 * Password policy attributes without tenantId.
 * Used when creating external auth tenants where tenantId is not required.
 */
export interface PasswordPolicyAttributesWithoutTenant {
  minLength: number;
  maxLength: number | null;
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
        enforceHistory: attributes.enforceHistory,
        historyCount: attributes.historyCount,
        enableMaxAge: attributes.enableMaxAge,
        maxAgeDays: attributes.maxAgeDays,
        enableMinAge: attributes.enableMinAge,
        minAgeDays: attributes.minAgeDays,
        requireChangeOnFirstLogin: attributes.requireChangeOnFirstLogin,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
