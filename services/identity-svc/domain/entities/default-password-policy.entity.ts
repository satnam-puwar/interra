import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export type HistoryPolicy = { enabled: false; count?: never } | { enabled: true; count: number };

export type MaxAgePolicy = { enabled: false; days?: never } | { enabled: true; days: number };

export type MinAgePolicy = { enabled: false; days?: never } | { enabled: true; days: number };

export interface DefaultPasswordAttributes {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  history: HistoryPolicy;
  maxAge: MaxAgePolicy;
  minAge: MinAgePolicy;
  requireChangeOnFirstLogin: boolean;
}

export class DefaultPasswordPolicy extends Entity<DefaultPasswordAttributes> {
  static create(
    attributes: DefaultPasswordAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): DefaultPasswordPolicy {
    // Validate on creation
    DefaultPasswordPolicy.validateAttributes(attributes);

    return new DefaultPasswordPolicy(
      {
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

  /**
   * Update the password policy attributes based on the provided values.
   * Validates all business rules and invariants.
   * @param attributes - Partial attributes to update
   * @param actorId - The user performing the update
   * @throws {BadValueError} If validation fails
   */
  update(attributes: Partial<DefaultPasswordAttributes>, actorId: UUID): void {
    // Create a merged set of attributes for validation (new values override current values)
    const updatedAttributes: DefaultPasswordAttributes = {
      minLength: attributes.minLength ?? this.attributes.minLength,
      maxLength: attributes.maxLength ?? this.attributes.maxLength,
      requireUppercase: attributes.requireUppercase ?? this.attributes.requireUppercase,
      requireLowercase: attributes.requireLowercase ?? this.attributes.requireLowercase,
      requireNumber: attributes.requireNumber ?? this.attributes.requireNumber,
      requireSpecialChar: attributes.requireSpecialChar ?? this.attributes.requireSpecialChar,
      history: attributes.history ?? this.attributes.history,
      maxAge: attributes.maxAge ?? this.attributes.maxAge,
      minAge: attributes.minAge ?? this.attributes.minAge,
      requireChangeOnFirstLogin:
        attributes.requireChangeOnFirstLogin ?? this.attributes.requireChangeOnFirstLogin,
    };

    // Validate the merged attributes
    DefaultPasswordPolicy.validateAttributes(updatedAttributes);

    // Apply the validated updates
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
    if (attributes.history !== undefined) {
      this.attributes.history = attributes.history;
    }
    if (attributes.maxAge !== undefined) {
      this.attributes.maxAge = attributes.maxAge;
    }
    if (attributes.minAge !== undefined) {
      this.attributes.minAge = attributes.minAge;
    }
    if (attributes.requireChangeOnFirstLogin !== undefined) {
      this.attributes.requireChangeOnFirstLogin = attributes.requireChangeOnFirstLogin;
    }

    this.touch(actorId);
  }

  /**
   * Validate password policy attributes against business rules
   * @param attributes - The attributes to validate
   * @throws {BadValueError} If validation fails
   */
  private static validateAttributes(attributes: DefaultPasswordAttributes): void {
    // Validate minimum length
    if (attributes.minLength < 1) {
      throw new BadValueError('Minimum password length must be at least 1');
    }

    // Validate maximum length is not less than minimum length
    if (attributes.maxLength < attributes.minLength) {
      throw new BadValueError('Password maximum length should be more than minimum length');
    }

    // Validate history settings
    if (attributes.history.enabled) {
      if (attributes.history.count < 1) {
        throw new BadValueError(
          'Password history count should be at least 1 when history enforcement is enabled',
        );
      }
      if (attributes.history.count > 24) {
        throw new BadValueError('Password history count cannot exceed 24 when enabled');
      }
    }

    // Validate maximum age settings
    if (attributes.maxAge.enabled) {
      if (attributes.maxAge.days < 1) {
        throw new BadValueError('Maximum password age must be at least 1 day when enabled');
      }
      if (attributes.maxAge.days > 365) {
        throw new BadValueError('Maximum password age cannot exceed 365 days when enabled');
      }
    }

    // Validate minimum age settings
    if (attributes.minAge.enabled) {
      if (attributes.minAge.days < 1) {
        throw new BadValueError('Minimum password age must be at least 1 day when enabled');
      }
      if (attributes.minAge.days > 90) {
        throw new BadValueError('Minimum password age cannot exceed 90 days when enabled');
      }
    }

    // Validate minimum age is not >= maximum age (when both enabled)
    if (
      attributes.maxAge.enabled &&
      attributes.minAge.enabled &&
      attributes.minAge.days >= attributes.maxAge.days
    ) {
      throw new BadValueError(
        'Maximum validity days of a password must be greater than minimum validity days',
      );
    }
  }
}
