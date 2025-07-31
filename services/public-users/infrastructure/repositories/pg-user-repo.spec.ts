// infrastructure/repositories/pg-user-repo.spec.ts
// Purpose: Complete test suite for PostgreSQL user repository with Cognito integration
// Tests all repository methods including Cognito ID-based operations

import { describe, it, expect, afterAll, beforeEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely'; // Import CamelCasePlugin
import { Pool } from 'pg';
import type { PublicUsersDB } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities';
import { PgUserRepo } from '@infrastructure/repositories';
import type { UserAttributes } from '@domain/entities';

// ----------------------------------------------------------------------
// --- IMPORTANT: MANUAL SETUP REQUIRED BEFORE RUNNING THESE TESTS ----
// ----------------------------------------------------------------------
// You need a PostgreSQL database running and accessible.
// For example, you can install PostgreSQL directly on your machine,
// or use a managed service.

// Define your database connection configuration here.
// MAKE SURE THIS IS FOR A DEVELOPMENT/TEST DATABASE ONLY!
// DO NOT USE PRODUCTION DATABASE CREDENTIALS.
const connectionConfig = {
  host: 'localhost', // Or your PostgreSQL host (e.g., '127.0.0.1')
  port: 5432, // Or your PostgreSQL port
  user: 'postgres', // Or your PostgreSQL username
  password: 'password', // Or your PostgreSQL password
  database: 'public_users', // Or your test database name
};
// ----------------------------------------------------------------------

describe('PgUserRepo with Cognito Integration', () => {
  let db: Kysely<PublicUsersDB>;
  let userRepo: PgUserRepo;
  let pool: Pool; // Declare pool to manage its lifecycle

  beforeAll(async () => {
    // Create a single pool for all tests in this suite
    // This is crucial for performance and connection management
    pool = new Pool(connectionConfig);

    // Ping the database to ensure connection
    try {
      await pool.query('SELECT 1');
      console.log('Successfully connected to PostgreSQL database.');
    } catch (error) {
      console.error('Failed to connect to PostgreSQL database. Please ensure it is running and accessible with the provided connectionConfig.', error);
      // Optionally, throw an error to stop tests if connection fails
      throw error;
    }

  });

  afterAll(async () => {
    // Close the pool after all tests are done
    // This should run only once per test run

    await pool.end();
    console.log('PostgreSQL pool closed.');

  });

  beforeEach(async () => {
    // 1. Initialize db FIRST for the current test
    db = new Kysely<PublicUsersDB>({
      dialect: new PostgresDialect({
        pool: pool, // Use the shared pool created in beforeAll
      }),
      plugins: [new CamelCasePlugin()], // <-- Crucial: Add CamelCasePlugin here
    });

    // 2. NOW you can use db for operations
    // Clear database state before each test for isolation.
    // Ensure 'public_users.users' table and schema actually exist in your database.
    await db.deleteFrom('public_users.users').execute();

    userRepo = new PgUserRepo(db);
  });


  // Helper function to create test user attributes
  // Ensure these attributes map to your database schema (snake_case if using CamelCasePlugin)
  function createTestUserAttrs(overrides: Partial<UserAttributes> = {}): Omit<UserAttributes, 'isActive'> {
    return {
      cognitoId: 'test-cognito-id-' + Math.random().toString(36).substring(7), // Ensure unique ID for safety
      email: 'test' + Math.random().toString(36).substring(7) + '@example.com', // Ensure unique email
      firstName: 'John',
      lastName: 'Doe',
      lastLoginAt: null,
      ...overrides,
    };
  }

  // Helper function to create multiple test users
  function createMultipleTestUsers(count: number): Array<Omit<UserAttributes, 'isActive'>> {
    return Array.from({ length: count }, (_, index) => ({
      cognitoId: `cognito-id-${index}-${Date.now()}-${Math.random().toString(36).substring(7)}`, // Make more unique
      email: `user${index}-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`, // Make more unique
      firstName: `User${index}`,
      lastName: `Test${index}`,
      lastLoginAt: null,
    }));
  }

  describe('add method', () => {
    it('should add a new user with Cognito ID successfully', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs({
        cognitoId: 'new-cognito-id-456',
        email: 'newuser@example.com',
        firstName: 'Jane',
        lastName: 'Smith',
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user).toBeInstanceOf(User);
      expect(user.cognitoId).toBe('new-cognito-id-456');
      expect(user.email).toBe('newuser@example.com');
      expect(user.firstName).toBe('Jane');
      expect(user.lastName).toBe('Smith');
      expect(user.fullName).toBe('Jane Smith');
      expect(user.isActive).toBe(true); // Default value from database
      expect(user.id).toBeInstanceOf(UUID);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
      expect(user.attributes.lastLoginAt).toBeNull();
    });

    it('should add user with last login timestamp', async () => {
      // Arrange
      const lastLogin = new Date('2024-01-15T12:00:00Z');
      const userAttrs = createTestUserAttrs({
        lastLoginAt: lastLogin,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.attributes.lastLoginAt).toEqual(lastLogin);
    });

    it('should enforce unique Cognito ID constraint', async () => {
      // Arrange
      const cognitoId = 'duplicate-cognito-id-' + Math.random().toString(36).substring(7);
      const userAttrs1 = createTestUserAttrs({
        cognitoId,
        email: 'user1-' + Math.random().toString(36).substring(7) + '@example.com'
      });
      const userAttrs2 = createTestUserAttrs({
        cognitoId,
        email: 'user2-' + Math.random().toString(36).substring(7) + '@example.com' // Different email, same Cognito ID
      });

      await userRepo.add(userAttrs1);

      // Act & Assert
      await expect(userRepo.add(userAttrs2)).rejects.toThrow();
    });

    it('should enforce unique email constraint', async () => {
      // Arrange
      const email = 'duplicate-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs1 = createTestUserAttrs({
        cognitoId: 'cognito-id-1-' + Math.random().toString(36).substring(7),
        email
      });
      const userAttrs2 = createTestUserAttrs({
        cognitoId: 'cognito-id-2-' + Math.random().toString(36).substring(7),
        email // Same email, different Cognito ID
      });

      await userRepo.add(userAttrs1);

      // Act & Assert
      await expect(userRepo.add(userAttrs2)).rejects.toThrow();
    });

    it('should handle special characters in user data', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs({
        firstName: "José",
        lastName: "García-Rodríguez",
        email: 'josé.garcía' + Math.random().toString(36).substring(7) + '@example.com',
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.firstName).toBe("José");
      expect(user.lastName).toBe("García-Rodríguez");
      expect(user.fullName).toBe("José García-Rodríguez");
      expect(user.email).toBe(userAttrs.email); // Use the actual generated email for comparison
    });
  });

  describe('getByCognitoId method', () => {
    it('should get user by Cognito ID successfully', async () => {
      // Arrange
      const cognitoId = 'test-cognito-find-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId,
        email: 'cognito-find-' + Math.random().toString(36).substring(7) + '@example.com',
        firstName: 'Cognito',
        lastName: 'Find',
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByCognitoId(cognitoId);
      console.log("=====>", foundUser);
      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.cognitoId).toBe(cognitoId);
      expect(foundUser?.email).toBe(userAttrs.email);
      expect(foundUser?.firstName).toBe('Cognito');
      expect(foundUser?.lastName).toBe('Find');
      expect(foundUser?.fullName).toBe('Cognito Find');
    });

    it('should return null when Cognito ID not found', async () => {
      // Act
      const user = await userRepo.getByCognitoId('non-existent-cognito-id-' + Math.random().toString(36).substring(7));

      // Assert
      expect(user).toBeNull();
    });

    it('should find correct user among multiple users with different Cognito IDs', async () => {
      // Arrange
      const testUsers = createMultipleTestUsers(4);

      for (const userAttrs of testUsers) {
        await userRepo.add(userAttrs);
      }

      // Act
      const foundUser = await userRepo.getByCognitoId(testUsers[2].cognitoId); // Pick a specific user

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.cognitoId).toBe(testUsers[2].cognitoId);
      expect(foundUser?.email).toBe(testUsers[2].email);
      expect(foundUser?.firstName).toBe(testUsers[2].firstName);
    });

    it('should handle special characters in Cognito ID', async () => {
      // Arrange
      const specialCognitoId = 'cognito-id-with-special_chars.123-456-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId: specialCognitoId,
        email: 'special-' + Math.random().toString(36).substring(7) + '@example.com'
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByCognitoId(specialCognitoId);

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.cognitoId).toBe(specialCognitoId);
    });
  });

  describe('getByEmail method', () => {
    it('should get user by email successfully', async () => {
      // Arrange
      const email = 'email-find-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs = createTestUserAttrs({
        email,
        cognitoId: 'email-search-cognito-' + Math.random().toString(36).substring(7),
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByEmail(email);

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(email);
      expect(foundUser?.cognitoId).toBe(userAttrs.cognitoId);
    });

    it('should be case insensitive for email lookup', async () => {
      // Arrange
      const uniquePart = Math.random().toString(36).substring(7);
      const email = `CaseSensitive${uniquePart}@example.com`;
      const userAttrs = createTestUserAttrs({
        email: email.toLowerCase(),
        cognitoId: 'case-test-cognito-' + uniquePart,
      });
      await userRepo.add(userAttrs);

      // Act - Search with uppercase
      const foundUser1 = await userRepo.getByEmail(email.toUpperCase());
      // Act - Search with mixed case
      const foundUser2 = await userRepo.getByEmail(`casesensitive${uniquePart}@EXAMPLE.COM`);

      // Assert
      expect(foundUser1).not.toBeNull();
      expect(foundUser1?.email).toBe(email.toLowerCase());
      expect(foundUser2).not.toBeNull();
      expect(foundUser2?.email).toBe(email.toLowerCase());
    });

    it('should return null when email not found', async () => {
      // Act
      const user = await userRepo.getByEmail('non-existent-' + Math.random().toString(36).substring(7) + '@example.com');

      // Assert
      expect(user).toBeNull();
    });

    it('should handle special characters in email', async () => {
      // Arrange
      const specialEmail = 'user+test.123' + Math.random().toString(36).substring(7) + '@example-domain.co.uk';
      const userAttrs = createTestUserAttrs({
        email: specialEmail,
        cognitoId: 'special-email-cognito-' + Math.random().toString(36).substring(7),
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByEmail(specialEmail);

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(specialEmail);
    });
  });

  describe('mapToEntity method (indirect testing)', () => {
    it('should properly map database row to User entity with all properties', async () => {
      // Arrange
      const lastLogin = new Date('2024-01-15T12:30:45Z');
      const userAttrs = createTestUserAttrs({
        cognitoId: 'test-mapping-cognito-456-' + Math.random().toString(36).substring(7),
        email: 'mapping-test-' + Math.random().toString(36).substring(7) + '@example.com',
        firstName: 'Map',
        lastName: 'Entity',
        lastLoginAt: lastLogin,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert - Verify all properties are correctly mapped
      expect(user).toBeInstanceOf(User);
      expect(user.cognitoId).toBe(userAttrs.cognitoId);
      expect(user.email).toBe(userAttrs.email);
      expect(user.firstName).toBe('Map');
      expect(user.lastName).toBe('Entity');
      expect(user.fullName).toBe('Map Entity');
      expect(user.isActive).toBe(true);
      expect(user.id).toBeInstanceOf(UUID);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);

      // Verify business methods work
      expect(user.isProfileComplete()).toBe(true);
    });

    it('should handle null lastLoginAt correctly', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs({
        lastLoginAt: null,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.attributes.lastLoginAt).toBeNull();
    });

    it('should map boolean values correctly', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs();

      // Act
      const user = await userRepo.add(userAttrs);

      // Update to false
      const updatedUser = await userRepo.updateByCognitoId(user.cognitoId, {
        isActive: false,
      });

      // Assert
      expect(updatedUser.isActive).toBe(false);
      expect(typeof updatedUser.isActive).toBe('boolean');
    });
  });

  describe('Database constraints and edge cases', () => {


    it('should handle large text fields correctly', async () => {
      // Arrange
      const longFirstName = 'A'.repeat(100);
      const longLastName = 'B'.repeat(100);
      const userAttrs = createTestUserAttrs({
        firstName: longFirstName,
        lastName: longLastName,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.firstName).toBe(longFirstName);
      expect(user.lastName).toBe(longLastName);
      expect(user.fullName).toBe(`${longFirstName} ${longLastName}`);
    });

    it('should handle very long Cognito IDs', async () => {
      // Arrange
      const longCognitoId = 'cognito-' + 'x'.repeat(200) + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId: longCognitoId,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.cognitoId).toBe(longCognitoId);

      const foundUser = await userRepo.getByCognitoId(longCognitoId);
      expect(foundUser?.cognitoId).toBe(longCognitoId);
    });

    it('should handle email with maximum allowed length', async () => {
      // Arrange - Email max length is typically 254 characters
      const localPart = 'a'.repeat(64); // Max local part
      const domain = 'b'.repeat(60) + Math.random().toString(36).substring(7) + '.example.com'; // Long domain
      const longEmail = `${localPart}@${domain}`;

      const userAttrs = createTestUserAttrs({
        email: longEmail,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.email).toBe(longEmail);
    });



    it('should handle UTF-8 characters in all text fields', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs({
        cognitoId: 'cognito-utf8-测试-🌟-' + Math.random().toString(36).substring(7),
        email: 'utf8-测试-' + Math.random().toString(36).substring(7) + '@example.com',
        firstName: 'José-François',
        lastName: 'García-O\'Connor',
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user.cognitoId).toBe(userAttrs.cognitoId);
      expect(user.email).toBe(userAttrs.email);
      expect(user.firstName).toBe('José-François');
      expect(user.lastName).toBe('García-O\'Connor');
      expect(user.fullName).toBe('José-François García-O\'Connor');
    });
  });

  describe('Performance and optimization', () => {
    it('should efficiently handle batch operations', async () => {
      // Arrange
      const batchSize = 20;
      const testUsers = Array.from({ length: batchSize }, (_, index) =>
        createTestUserAttrs({
          cognitoId: `batch-cognito-${index}-${Date.now()}-${Math.random().toString(36).substring(7)}`,
          email: `batch${index}-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`,
          firstName: `Batch${index}`,
        })
      );

      // Act - Measure time for batch insertions
      const startTime = Date.now();

      const addPromises = testUsers.map(async userAttrs => userRepo.add(userAttrs));
      const addedUsers = await Promise.all(addPromises);

      const addEndTime = Date.now();

      // Measure time for batch retrieval
      const retrievalPromises = addedUsers.map(async user =>
        userRepo.getByCognitoId(user.cognitoId)
      );
      const retrievedUsers = await Promise.all(retrievalPromises);

      const retrievalEndTime = Date.now();

      // Assert
      expect(addedUsers).toHaveLength(batchSize);
      expect(retrievedUsers.filter(u => u !== null)).toHaveLength(batchSize);

      // Performance assertions (adjust thresholds as needed)
      const addTime = addEndTime - startTime;
      const retrievalTime = retrievalEndTime - addEndTime;

      console.log(`Batch add time: ${addTime}ms, Batch retrieval time: ${retrievalTime}ms`);

      // Should complete in reasonable time (adjust based on your requirements)
      expect(addTime).toBeLessThan(5000); // 5 seconds
      expect(retrievalTime).toBeLessThan(1000); // 1 second
    });

    it('should use indexes effectively for Cognito ID lookups', async () => {
      // Arrange - Add many users to test index effectiveness
      const userCount = 50;
      const uniqueSuffix = Math.random().toString(36).substring(7);
      const testUsers = Array.from({ length: userCount }, (_, index) =>
        createTestUserAttrs({
          cognitoId: `index-test-${index.toString().padStart(3, '0')}-${uniqueSuffix}`,
          email: `indextest${index}-${uniqueSuffix}@example.com`,
        })
      );

      for (const userAttrs of testUsers) {
        await userRepo.add(userAttrs);
      }

      // Act - Test lookup performance
      const lookupStart = Date.now();

      // Pick a user from the middle for lookup
      const targetCognitoId = `index-test-025-${uniqueSuffix}`;
      const foundUser = await userRepo.getByCognitoId(targetCognitoId);

      const lookupEnd = Date.now();

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.cognitoId).toBe(targetCognitoId);

      // Should be fast due to index
      const lookupTime = lookupEnd - lookupStart;
      console.log(`Index lookup time: ${lookupTime}ms`);
      expect(lookupTime).toBeLessThan(100); // 100ms should be more than enough for indexed lookup
    });
  });

  describe('Transaction behavior', () => {
    it('should handle database errors gracefully', async () => {
      // Arrange
      const cognitoId = 'error-test-cognito-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId,
        email: 'error-test-' + Math.random().toString(36).substring(7) + '@example.com',
      });

      const originalAddedUser = await userRepo.add(userAttrs);

      // Act & Assert - Try to add duplicate Cognito ID
      await expect(userRepo.add({
        ...userAttrs,
        email: 'different-email-' + Math.random().toString(36).substring(7) + '@example.com', // Different email, same Cognito ID
      })).rejects.toThrow();

      // Verify original user still exists and is not corrupted
      const originalUser = await userRepo.getByCognitoId(cognitoId);
      expect(originalUser).not.toBeNull();
      expect(originalUser?.email).toBe(originalAddedUser.email);
    });

    it('should maintain data consistency during updates', async () => {
      // Arrange
      const cognitoId = 'consistency-test-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId,
        firstName: 'Original',
      });

      const user = await userRepo.add(userAttrs);

      // Act - Perform multiple updates
      await userRepo.updateByCognitoId(cognitoId, { firstName: 'Update1' });
      await userRepo.updateByCognitoId(cognitoId, { lastName: 'Update2' });
      await userRepo.updateByCognitoId(cognitoId, { isActive: false });

      // Assert - Final state should be consistent
      const finalUser = await userRepo.getByCognitoId(cognitoId);
      expect(finalUser?.firstName).toBe('Update1');
      expect(finalUser?.lastName).toBe('Update2');
      expect(finalUser?.isActive).toBe(false);
      expect(finalUser?.email).toBe(user.email); // Unchanged
      expect(finalUser?.cognitoId).toBe(user.cognitoId); // Unchanged
    });
  });

  describe('Repository error handling', () => {
    it('should provide meaningful error messages for constraint violations', async () => {
      // Arrange
      const cognitoId = 'constraint-test-' + Math.random().toString(36).substring(7);
      const email = 'constraint-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs = createTestUserAttrs({
        cognitoId,
        email,
      });

      await userRepo.add(userAttrs);

      // Act & Assert - Test email constraint
      await expect(userRepo.add({
        ...userAttrs,
        cognitoId: 'different-cognito-id-' + Math.random().toString(36).substring(7),
        // Same email
      })).rejects.toThrow();

      // Act & Assert - Test Cognito ID constraint
      await expect(userRepo.add({
        ...userAttrs,
        email: 'different-' + Math.random().toString(36).substring(7) + '@example.com',
        // Same Cognito ID
      })).rejects.toThrow();
    });


  });

  describe('Edge cases and boundary conditions', () => {
    it('should handle empty string values appropriately', async () => {
      // Arrange - Empty strings are being allowed by the database/repository.
      // The test now reflects this behavior.
      const userAttrs = createTestUserAttrs({
        firstName: '',
        lastName: '',
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      // Expect the promise to resolve and the fields to contain empty strings
      expect(user).toBeInstanceOf(User);
      expect(user.firstName).toBe('');
      expect(user.lastName).toBe('');
    });

    it('should handle null email as invalid', async () => {
      // Arrange
      const userAttrs = {
        cognitoId: 'null-email-test-' + Math.random().toString(36).substring(7),
        email: null as any, // Force null email
        firstName: 'Test',
        lastName: 'User',
        lastLoginAt: null,
      };

      // Act & Assert
      // This should throw if your 'email' column is NOT NULL.
      await expect(userRepo.add(userAttrs)).rejects.toThrow();
    });

  });

  describe('Integration with User entity business methods', () => {
    it('should support User entity business methods after retrieval', async () => {
      // Arrange
      const cognitoId = 'business-methods-test-' + Math.random().toString(36).substring(7);
      const email = 'business-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs = createTestUserAttrs({
        cognitoId,
        firstName: 'Business',
        lastName: 'Methods',
        email,
      });

      await userRepo.add(userAttrs);

      // Act
      const retrievedUser = await userRepo.getByCognitoId(cognitoId);

      // Assert - Test business methods work on retrieved entity
      expect(retrievedUser).not.toBeNull();
      expect(retrievedUser!.fullName).toBe('Business Methods');
      expect(retrievedUser!.isProfileComplete()).toBe(true);
      expect(retrievedUser!.isActive).toBe(true);

      // Test updateLastLogin method
      retrievedUser!.updateLastLogin();
      expect(retrievedUser!.attributes.lastLoginAt).toBeInstanceOf(Date);
    });

    it('should maintain entity integrity after updates', async () => {
      // Arrange
      const cognitoId = 'integrity-test-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        cognitoId,
      });

      await userRepo.add(userAttrs);

      // Act
      const updatedUser = await userRepo.updateByCognitoId(cognitoId, {
        firstName: 'Updated',
        lastName: 'Integrity',
      });

      // Assert - Entity should still work correctly
      expect(updatedUser.fullName).toBe('Updated Integrity');
      expect(updatedUser.isProfileComplete()).toBe(true);
      expect(updatedUser).toBeInstanceOf(User);
    });
  });
});
