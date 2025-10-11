import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface DefaultPasswordAttributes {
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

export class DefaultPasswordPolicy extends Entity<DefaultPasswordAttributes> {
  static create(
    attributes: DefaultPasswordAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): DefaultPasswordPolicy {
    return new DefaultPasswordPolicy(
      {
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

  // System user ID for operations without authentication
  static readonly SYSTEM_USER_ID = '12345678-1234-4123-a123-123456789012';
}
