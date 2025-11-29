import type { BulkUserInput, NormalizedUserRow, BulkUploadErrorDTO } from '@app/dtos/bulk-user';
import { ValidationError } from '@intterra/errors';

export interface BulkValidationResult {
  normalizedRows: NormalizedUserRow[];
  errors: BulkUploadErrorDTO[];
}

export class BulkUserValidator {
  private static readonly EMAIL_REGEX =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

  private static readonly USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,50}$/;

  /**
   * Normalizes and validates the bulk user payload
   */
  static validateAndNormalize(users: BulkUserInput[]): BulkValidationResult {
    const normalizedRows: NormalizedUserRow[] = [];
    const errors: BulkUploadErrorDTO[] = [];

    // Track duplicates during normalization/validation to avoid second pass
    const seenEmails = new Map<string, number>();
    const seenUsernames = new Map<string, number>();

    // Single pass: normalize, validate, and check for duplicates
    users.forEach((user, index) => {
      const rowIndex = index + 1;
      const rowNumber = user.rowNumber ?? rowIndex;

      try {
        const normalizedRow = this.normalizeUserRow(user, rowIndex);

        // Validate individual row
        const rowErrors = this.validateUserRow(normalizedRow, rowNumber);
        errors.push(...rowErrors);

        // Check for duplicate emails in payload
        if (seenEmails.has(normalizedRow.emailLower)) {
          const firstSeenRow = seenEmails.get(normalizedRow.emailLower)!;
          errors.push({
            type: 'DUPLICATE_IN_PAYLOAD',
            message: `Email already used in payload (first seen at row ${firstSeenRow})`,
            rowNumber,
          });
        } else {
          seenEmails.set(normalizedRow.emailLower, rowNumber);
        }

        // Check for duplicate usernames in payload
        if (seenUsernames.has(normalizedRow.usernameNorm)) {
          const firstSeenRow = seenUsernames.get(normalizedRow.usernameNorm)!;
          errors.push({
            type: 'DUPLICATE_IN_PAYLOAD',
            message: `Username already used in payload (first seen at row ${firstSeenRow})`,
            rowNumber,
          });
        } else {
          seenUsernames.set(normalizedRow.usernameNorm, rowNumber);
        }

        normalizedRows.push(normalizedRow);
      } catch (error) {
        // Convert to ValidationError if needed and extract message
        const validationError =
          error instanceof ValidationError
            ? error
            : new ValidationError(error instanceof Error ? error.message : 'Invalid data format');

        errors.push({
          type: 'SCHEMA_ERROR',
          message: `Row ${rowNumber}: ${validationError.message}`,
          rowNumber,
        });
      }
    });

    return { normalizedRows, errors };
  }

  /**
   * Normalizes a single user row
   */
  private static normalizeUserRow(user: BulkUserInput, rowIndex: number): NormalizedUserRow {
    // Trim and normalize strings
    const firstName = (user.firstName || '').toString().trim();
    const lastName = (user.lastName || '').toString().trim();
    const email = (user.email || '').toString().trim();
    const username = (user.username || '').toString().trim();
    const phoneNumber =
      user.phoneNumber != null && user.phoneNumber !== '' ? user.phoneNumber.toString().trim() : undefined;

    // Normalize email to lowercase for uniqueness checks
    const emailLower = email.toLowerCase();

    const usernameNorm = username.toLowerCase();

    // Normalize roles and groups arrays
    const roles = Array.isArray(user.roles)
      ? user.roles.map(role => (role == null ? '' : String(role).trim())).filter(Boolean)
      : [];
    const groups = Array.isArray(user.groups)
      ? user.groups.map(group => (group == null ? '' : String(group).trim())).filter(Boolean)
      : [];

    // Build normalized row with required fields first
    const normalizedRow: NormalizedUserRow = {
      ...user,
      firstName,
      lastName,
      email,
      username,
      roles,
      groups,
      emailLower,
      usernameNorm,
      rowIndex,
    };

    // Add optional fields only if defined (matches project pattern from incident.ts and invitation.ts)
    if (phoneNumber !== undefined) normalizedRow.phoneNumber = phoneNumber;

    return normalizedRow;
  }

  /**
   * Validates a single normalized user row
   */
  private static validateUserRow(row: NormalizedUserRow, rowNumber: number): BulkUploadErrorDTO[] {
    const errors: BulkUploadErrorDTO[] = [];

    // Validate required fields
    if (!row.firstName) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: First name is required`,
        rowNumber,
      });
    }

    if (!row.lastName) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Last name is required`,
        rowNumber,
      });
    }

    if (!row.email) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Email is required`,
        rowNumber,
      });
    } else if (!this.EMAIL_REGEX.test(row.email)) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Invalid email format`,
        rowNumber,
      });
    }

    if (!row.username) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Username is required`,
        rowNumber,
      });
    } else if (!this.USERNAME_REGEX.test(row.username)) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Username must be 3-50 characters and contain only letters, numbers, dots, underscores, and hyphens`,
        rowNumber,
      });
    }

    // Validate field lengths
    if (row.firstName.length > 100) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: First name cannot exceed 100 characters`,
        rowNumber,
      });
    }

    if (row.lastName.length > 100) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Last name cannot exceed 100 characters`,
        rowNumber,
      });
    }

    if (row.email.length > 254) {
      errors.push({
        type: 'SCHEMA_ERROR',
        message: `Row ${rowNumber}: Email cannot exceed 254 characters`,
        rowNumber,
      });
    }

    return errors;
  }
}
