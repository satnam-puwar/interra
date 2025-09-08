import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PasswordAttributes {
  tenantId: string;
  minLength: string | null;
  maxLength: string;
  requireUppercase: string | null;
  requireLowercase: string | null;
  requireNumber: string | null;
  requireSpecialChar: string | null;
  enforceHistory: string | null;
  historyCount: string | null;
  enableMaxAge: string | null;
  maxAgeDays: string | null;
  enableMinAge: string | null;
  minAgeDays: string | null;
  requireChangeOnFirstLogin: string | null;
  tempPassMinLength: string | null;
  tempPassRequireUppercase: string | null;
  tempPassRequireLowercase: string | null;
  tempPassRequireNumber: string | null;
  tempPassRequireSpecialChar: string | null;
}

export class PasswordPolicy extends Entity<PasswordAttributes> {
  static create(
    attributes: {
      tenantId: string;
      minLength: string | null;
      maxLength: string;
      requireUppercase: string | null;
      requireLowercase: string | null;
      requireNumber: string | null;
      requireSpecialChar: string | null;
      enforceHistory: string | null;
      historyCount: string | null;
      enableMaxAge: string | null;
      maxAgeDays: string | null;
      enableMinAge: string | null;
      minAgeDays: string | null;
      requireChangeOnFirstLogin: string | null;
      tempPassMinLength: string | null;
      tempPassRequireUppercase: string | null;
      tempPassRequireLowercase: string | null;
      tempPassRequireNumber: string | null;
      tempPassRequireSpecialChar: string | null;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): PasswordPolicy {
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
        tempPassMinLength: attributes.tempPassMinLength,
        tempPassRequireUppercase: attributes.tempPassRequireUppercase,
        tempPassRequireLowercase: attributes.tempPassRequireLowercase,
        tempPassRequireNumber: attributes.tempPassRequireNumber,
        tempPassRequireSpecialChar: attributes.tempPassRequireSpecialChar,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
