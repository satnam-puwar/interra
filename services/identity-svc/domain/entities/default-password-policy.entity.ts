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

  /**
   * Update the password policy attributes based on the provided values
   * @param attributes - Partial attributes to update
   * @param actorId - The user performing the update
   */
  update(attributes: Partial<DefaultPasswordAttributes>, actorId: UUID): void {
    if (attributes.minLength !== undefined) {
      this.attributes.minLength = attributes.minLength;
    }
    if (attributes.maxLength !== undefined) {
      this.attributes.maxLength = attributes.maxLength;
    }
    if (attributes.requireUppercase !== undefined) {
      this.attributes.requireUppercase = attributes.requireUppercase;
    }
    if (attributes.requireLowercase !== undefined) {
      this.attributes.requireLowercase = attributes.requireLowercase;
    }
    if (attributes.requireNumber !== undefined) {
      this.attributes.requireNumber = attributes.requireNumber;
    }
    if (attributes.requireSpecialChar !== undefined) {
      this.attributes.requireSpecialChar = attributes.requireSpecialChar;
    }
    if (attributes.enforceHistory !== undefined) {
      this.attributes.enforceHistory = attributes.enforceHistory;
    }
    if (attributes.historyCount !== undefined) {
      this.attributes.historyCount = attributes.historyCount;
    }
    if (attributes.enableMaxAge !== undefined) {
      this.attributes.enableMaxAge = attributes.enableMaxAge;
    }
    if (attributes.maxAgeDays !== undefined) {
      this.attributes.maxAgeDays = attributes.maxAgeDays;
    }
    if (attributes.enableMinAge !== undefined) {
      this.attributes.enableMinAge = attributes.enableMinAge;
    }
    if (attributes.minAgeDays !== undefined) {
      this.attributes.minAgeDays = attributes.minAgeDays;
    }
    if (attributes.requireChangeOnFirstLogin !== undefined) {
      this.attributes.requireChangeOnFirstLogin = attributes.requireChangeOnFirstLogin;
    }

    this.touch(actorId);
  }
}
