import { describe, it, expect } from 'vitest';
import { BulkUserValidator } from './bulk-user-validator';

describe('BulkUserValidator', () => {
  describe('validateAndNormalize', () => {
    it('should validate a valid user payload', () => {
      const users = [
        {
          rowNumber: 1,
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'johndoe',
          roles: ['Admin'],
          groups: ['IT Department'],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.errors).toHaveLength(0);

      const [normalizedUser] = result.normalizedRows;
      expect(normalizedUser.emailLower).toBe('john.doe@example.com');
      expect(normalizedUser.usernameNorm).toBe('johndoe');
      expect(normalizedUser.roles).toEqual(['Admin']);
      expect(normalizedUser.groups).toEqual(['IT Department']);
      expect(normalizedUser.rowIndex).toBe(1);
    });

    it('should detect validation errors', () => {
      const users = [
        {
          firstName: '', // Invalid: empty
          lastName: 'Doe',
          email: 'invalid-email', // Invalid: bad format
          username: 'a', // Invalid: too short
          roles: ['Admin'],
          groups: ['IT Department'],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.errors.length).toBeGreaterThan(0);

      // Check for specific validation errors with 'Row 1:' prefix
      const errorMessages = result.errors.map(e => e.message);
      expect(errorMessages.some(msg => msg.includes('Row 1: First name is required'))).toBe(true);
      expect(errorMessages.some(msg => msg.includes('Row 1: Invalid email format'))).toBe(true);
      expect(errorMessages.some(msg => msg.includes('Row 1: Username must be 3-50 characters'))).toBe(true);
    });

    it('should detect payload duplicates', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'johndoe',
          roles: ['Admin'],
          groups: [],
        },
        {
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'john.doe@example.com', // Duplicate email
          username: 'janesmith',
          roles: ['User'],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(2);
      expect(result.errors.length).toBeGreaterThan(0);

      const duplicateError = result.errors.find(e => e.type === 'DUPLICATE_IN_PAYLOAD');
      expect(duplicateError).toBeDefined();
      expect(duplicateError!.message).toContain('Email already used in payload');
    });

    it('should normalize email case and trim whitespace', () => {
      const users = [
        {
          firstName: '  John  ',
          lastName: '  Doe  ',
          email: '  John.Doe@EXAMPLE.COM  ',
          username: '  johndoe  ',
          roles: ['  Admin  ', ''],
          groups: ['  IT Department  ', ''],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);

      const [normalizedUser] = result.normalizedRows;
      expect(normalizedUser.firstName).toBe('John');
      expect(normalizedUser.lastName).toBe('Doe');
      expect(normalizedUser.email).toBe('John.Doe@EXAMPLE.COM');
      expect(normalizedUser.emailLower).toBe('john.doe@example.com');
      expect(normalizedUser.username).toBe('johndoe');
      expect(normalizedUser.usernameNorm).toBe('johndoe');
      expect(normalizedUser.roles).toEqual(['Admin']); // Empty strings filtered out
      expect(normalizedUser.groups).toEqual(['IT Department']); // Empty strings filtered out
    });

    it('should handle empty arrays for roles and groups', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.errors).toHaveLength(0);

      const [normalizedUser] = result.normalizedRows;
      expect(normalizedUser.roles).toEqual([]);
      expect(normalizedUser.groups).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('should handle non-array roles and groups', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: 'Admin' as any, // Not an array
          groups: null as any, // Not an array
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      // Should handle non-array gracefully by converting to empty array
      expect(result.normalizedRows[0].roles).toEqual([]);
      expect(result.normalizedRows[0].groups).toEqual([]);
    });

    it('should handle null and undefined values in roles/groups arrays', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: ['Admin', null, undefined, '', 'User'] as any,
          groups: [null, 'IT', '', undefined, 'Sales'] as any,
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      // Should filter out null, undefined, and empty strings
      expect(result.normalizedRows[0].roles).toEqual(['Admin', 'User']);
      expect(result.normalizedRows[0].groups).toEqual(['IT', 'Sales']);
    });

    it('should handle errors during row normalization', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
        // Simulate an object that throws during toString()
        {
          firstName: {
            toString: () => {
              throw new Error('toString failed');
            },
          },
          lastName: 'Doe',
          email: 'error@example.com',
          username: 'erroruser',
          roles: [],
          groups: [],
        } as any,
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      // First user should normalize fine, second should fail
      expect(result.normalizedRows).toHaveLength(1);
      expect(result.normalizedRows[0].firstName).toBe('John');
      // Second user should have a schema error with row number and not be normalized
      expect(
        result.errors.some(
          e => e.type === 'SCHEMA_ERROR' && e.message.includes('Row 2:') && e.message.includes('toString failed'),
        ),
      ).toBe(true);
    });

    it('should detect duplicate usernames in payload', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
        {
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'jane@example.com',
          username: 'johndoe', // Duplicate username
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(2);
      const duplicateError = result.errors.find(
        e => e.type === 'DUPLICATE_IN_PAYLOAD' && e.message.includes('Username'),
      );
      expect(duplicateError).toBeDefined();
    });

    it('should handle missing rowNumber and use index instead', () => {
      const users = [
        {
          // No rowNumber property
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.normalizedRows[0].rowIndex).toBe(1);
    });

    it('should validate lastName is required', () => {
      const users = [
        {
          firstName: 'John',
          lastName: '', // Empty
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: Last name is required'))).toBe(true);
    });

    it('should validate email is required', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: '', // Empty
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: Email is required'))).toBe(true);
    });

    it('should validate username is required', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: '', // Empty
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: Username is required'))).toBe(true);
    });

    it('should validate firstName length limit (100 characters)', () => {
      const users = [
        {
          firstName: 'a'.repeat(101), // Exceeds limit
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: First name cannot exceed 100 characters'))).toBe(true);
    });

    it('should validate lastName length limit (100 characters)', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'a'.repeat(101), // Exceeds limit
          email: 'john@example.com',
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: Last name cannot exceed 100 characters'))).toBe(true);
    });

    it('should validate email length limit (254 characters)', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'a'.repeat(255) + '@example.com', // Exceeds limit
          username: 'johndoe',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.errors.some(e => e.message.includes('Row 1: Email cannot exceed 254 characters'))).toBe(true);
    });

    it('should handle phoneNumber as optional field', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          phoneNumber: '+1-555-1234',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.normalizedRows[0].phoneNumber).toBe('+1-555-1234');
      expect(result.errors).toHaveLength(0);
    });

    it('should preserve empty string when phoneNumber is empty', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          phoneNumber: '',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      // phoneNumber comes from spread operator, so empty string is preserved from input
      expect(result.normalizedRows[0].phoneNumber).toBe('');
    });

    it('should not override phoneNumber when null (stays from spread)', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'johndoe',
          phoneNumber: null as any,
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      // phoneNumber is null from spread, not overridden since undefined check fails
      expect(result.normalizedRows[0].phoneNumber).toBeNull();
    });

    it('should normalize username to lowercase', () => {
      const users = [
        {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          username: 'JohnDoe123',
          roles: [],
          groups: [],
        },
      ];

      const result = BulkUserValidator.validateAndNormalize(users);

      expect(result.normalizedRows).toHaveLength(1);
      expect(result.normalizedRows[0].username).toBe('JohnDoe123');
      expect(result.normalizedRows[0].usernameNorm).toBe('johndoe123');
    });
  });
});
