// infrastructure/repositories/pg-user-repo.spec.ts
// Purpose: Complete test suite for PostgreSQL user repository with  integration
// Tests all repository methods including  ID-based operations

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

describe('PgUserRepo with  Integration', () => {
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
      password: 'test-id-' + Math.random().toString(36).substring(7), // Ensure unique ID for safety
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
      password: `id-${index}-${Date.now()}-${Math.random().toString(36).substring(7)}`, // Make more unique
      email: `user${index}-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`, // Make more unique
      firstName: `User${index}`,
      lastName: `Test${index}`,
      lastLoginAt: null,
    }));
  }

  describe('add method', () => {
    it('should add a new user with ID successfully', async () => {
      // Arrange
      const userAttrs = createTestUserAttrs({
        password: 'new-id-456',
        email: 'newuser@example.com',
        firstName: 'Jane',
        lastName: 'Smith',
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert
      expect(user).toBeInstanceOf(User);
      expect(user?.id?.toString()).toBe('new-id-456');
      expect(user.email).toBe('newuser@example.com');
      expect(user.firstName).toBe('Jane');
      expect(user.lastName).toBe('Smith');
      expect(user.fullName).toBe('Jane Smith');
      expect(user.isActive).toBe(true); // Default value from database
      expect(user?.id?.toString()).toBeInstanceOf(UUID);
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

    it('should enforce unique  ID constraint', async () => {
      // Arrange
      const password = 'duplicate-password-' + Math.random().toString(36).substring(7);
      const userAttrs1 = createTestUserAttrs({
        password,
        email: 'user1-' + Math.random().toString(36).substring(7) + '@example.com'
      });
      const userAttrs2 = createTestUserAttrs({
        password,
        email: 'user2-' + Math.random().toString(36).substring(7) + '@example.com' // Different email, same  ID
      });

      await userRepo.add(userAttrs1);

      // Act & Assert
      await expect(userRepo.add(userAttrs2)).rejects.toThrow();
    });

    it('should enforce unique email constraint', async () => {
      // Arrange
      const email = 'duplicate-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs1 = createTestUserAttrs({
        password: 'password-1' + Math.random().toString(36).substring(7),
        email
      });
      const userAttrs2 = createTestUserAttrs({
        password: 'password-2' + Math.random().toString(36).substring(7),
        email // Same email, different  ID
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

  describe('getByid method', () => {
    it('should get user by ID successfully', async () => {
      // Arrange
      const password = 'password-1';
      const userAttrs = createTestUserAttrs({
        password,
        email: 'find-' + Math.random().toString(36).substring(7) + '@example.com',
        firstName: 'Test',
        lastName: 'Find',
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByEmail(userAttrs.email);
      console.log("=====>", foundUser);
      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.id).toBe(userAttrs.email);
      expect(foundUser?.email).toBe(userAttrs.email);
      expect(foundUser?.firstName).toBe('Test');
      expect(foundUser?.lastName).toBe('Find');
      expect(foundUser?.fullName).toBe('Test Find');
    });

    it('should return null when ID not found', async () => {
      // Act
      const user = await userRepo.getById('non-existent-id-' + Math.random().toString(36).substring(7));

      // Assert
      expect(user).toBeNull();
    });

    it('should find correct user among multiple users with different  IDs', async () => {
      // Arrange
      const testUsers = createMultipleTestUsers(4);

      for (const userAttrs of testUsers) {
        await userRepo.add(userAttrs);
      }

      // Act
      const foundUser = await userRepo.getByEmail(testUsers[2].email); // Pick a specific user

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.id).toBe(testUsers[2].email);
      expect(foundUser?.email).toBe(testUsers[2].email);
      expect(foundUser?.firstName).toBe(testUsers[2].firstName);
    });

    it('should handle special characters in ID', async () => {
      // Arrange
      const specialid = 'id-with-special_chars.123-456-' + Math.random().toString(36).substring(7);
      const userAttrs = createTestUserAttrs({
        password: specialid,
        email: 'special-' + Math.random().toString(36).substring(7) + '@example.com'
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByEmail(userAttrs.email);

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.id).toBe(specialid);
    });
  });

  describe('getByEmail method', () => {
    it('should get user by email successfully', async () => {
      // Arrange
      const email = 'email-find-' + Math.random().toString(36).substring(7) + '@example.com';
      const userAttrs = createTestUserAttrs({
        email,
        password: 'email-search' + Math.random().toString(36).substring(7),
      });
      await userRepo.add(userAttrs);

      // Act
      const foundUser = await userRepo.getByEmail(email);

      // Assert
      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(email);
    });

    it('should be case insensitive for email lookup', async () => {
      // Arrange
      const uniquePart = Math.random().toString(36).substring(7);
      const email = `CaseSensitive${uniquePart}@example.com`;
      const userAttrs = createTestUserAttrs({
        email: email.toLowerCase()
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
        email: specialEmail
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
        email: 'mapping-test-' + Math.random().toString(36).substring(7) + '@example.com',
        firstName: 'Map',
        lastName: 'Entity',
        lastLoginAt: lastLogin,
      });

      // Act
      const user = await userRepo.add(userAttrs);

      // Assert - Verify all properties are correctly mapped
      expect(user).toBeInstanceOf(User);
      expect(user.email).toBe(userAttrs.email);
      expect(user.firstName).toBe('Map');
      expect(user.lastName).toBe('Entity');
      expect(user.fullName).toBe('Map Entity');
      expect(user.isActive).toBe(true);
      expect(user?.id?.toString()).toBeInstanceOf(UUID);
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
      const updatedUser = await userRepo.updateById(user?.id?.toString(), {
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
  });
});
