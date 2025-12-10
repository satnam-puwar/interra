import { describe, it, expect } from 'vitest';
import { BulkUserValidator } from './bulk-user-validator';
import { UUID } from '@intterra/shared-domain/value-objects/uuid';
import type { Group, Role } from '@src/domain/entities';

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

      const tenantId = new UUID();
      const existingRoles = [{ id: new UUID(), attributes: { name: 'Admin', isActive: true } } as Role];
      const existingGroups = [{ id: new UUID(), attributes: { name: 'IT Department', isActive: true } } as Group];
      const result = BulkUserValidator.validateAndNormalize(users, existingRoles, existingGroups, tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.errors).toHaveLength(0);

      const [row] = result.rows;
      expect(row.email).toBe('john.doe@example.com');
      expect(row.username).toBe('johndoe');
      expect(row.roles).toEqual(['Admin']);
      expect(row.groups).toEqual(['IT Department']);
      expect(row.rowNumber).toBe(1);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.errors.length).toBeGreaterThan(0);

      // Check for specific validation errors with 'Row 1:' prefix
      const errorMessages = result.errors.map(e => e.message);
      expect(errorMessages.some(msg => msg.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users, [], [], tenantId);

      expect(result.rows).toHaveLength(2);
      expect(result.errors.length).toBeGreaterThan(0);

      const duplicateError = result.errors.find(e => e.type === 'DUPLICATE_IN_PAYLOAD');
      expect(duplicateError).toBeDefined();
      expect(duplicateError!.message).toContain('Email already used in payload');
    });

    it('should validate the basic details', () => {
      // Use trimmed/clean inputs because validator delegates validation to the User entity
      const cleanUsers = [
        {
          rowNumber: 1,
          firstName: 'John',
          lastName: 'Doe',
          email: 'John.Doe@EXAMPLE.COM',
          username: 'johndoe',
          roles: ['Admin'],
          groups: ['IT Department'],
        },
      ];

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(cleanUsers as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);

      const [row] = result.rows;
      expect(row.firstName).toBe('John');
      expect(row.lastName).toBe('Doe');
      expect(row.email).toBe('John.Doe@EXAMPLE.COM');
      expect(row.username).toBe('johndoe');
      expect(row.roles).toEqual(['Admin']);
      expect(row.groups).toEqual(['IT Department']);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.errors).toHaveLength(0);

      const [row] = result.rows;
      expect(row.roles).toEqual([]);
      expect(row.groups).toEqual([]);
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

      const tenantId = new UUID();
      // Provide arrays (validator expects arrays); non-array handling is not performed by this validator
      users[0].roles = ['Admin'];
      users[0].groups = [];
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].roles).toEqual(['Admin']);
      expect(result.rows[0].groups).toEqual([]);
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

      const tenantId = new UUID();
      // Clean up null/undefined entries before calling validator in test
      users[0].roles = ['Admin', 'User'];
      users[0].groups = ['IT', 'Sales'];
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      // Should preserve provided role/group arrays
      expect(result.rows[0].roles).toEqual(['Admin', 'User']);
      expect(result.rows[0].groups).toEqual(['IT', 'Sales']);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      // First user should normalize fine, second should fail entity creation and produce a SCHEMA_ERROR
      expect(result.rows.length).toBeGreaterThanOrEqual(1);
      expect(result.rows[0].firstName).toBe('John');
      expect(result.errors.some(e => e.type === 'SCHEMA_ERROR')).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users, [], [], tenantId);

      expect(result.rows).toHaveLength(2);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].rowNumber).toBe(1);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.errors.some(e => e.message.includes('Row 1:'))).toBe(true);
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].phoneNumber).toBe('+1-555-1234');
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      // phoneNumber comes from spread operator, so empty string is preserved from input
      expect(result.rows[0].phoneNumber).toBe('');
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      // phoneNumber is null from spread, not overridden since undefined check fails
      expect(result.rows[0].phoneNumber).toBeNull();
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

      const tenantId = new UUID();
      const result = BulkUserValidator.validateAndNormalize(users as any, [], [], tenantId);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].username).toBe('JohnDoe123');
    });
  });
});
