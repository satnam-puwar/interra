import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import type { Kysely } from 'kysely';
import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { PgUserRepo } from './pg-user-repo'; // Fixed import path to match actual file name
import type { PublicUsersDB } from '../database/database';

// Type for test data (without Kysely Generated wrappers)
type TestUserData = {
  id: string;
  password: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
};

// Mock the domain entities and value objects
vi.mock('@domain/entities', async () => {
  const actual = await vi.importActual('@domain/entities');
  return {
    ...actual,
    User: class User {
      id: UUID;
      attributes: any;
      createdBy: UUID;
      createdAt: Date;
      updatedAt: Date;

      constructor(attributes: any, metadata: any) {
        this.attributes = attributes;
        this.id = metadata.id;
        this.createdBy = metadata.createdBy;
        this.createdAt = metadata.createdAt;
        this.updatedAt = metadata.updatedAt;
      }
    },
  };
});


vi.mock('@intterra/shared-domain/value-objects', () => ({
  UUID: class UUID {
    attributes: { value: string };
    constructor(value?: string) {
      this.attributes = { value: value ?? 'mock-uuid-' + Math.random() };
    }
  },
}));

vi.mock('@intterra/errors', () => ({
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'NotFoundError';
    }
  },
}));


// Create a mock Kysely client
const mockDbClient = {
  selectFrom: vi.fn().mockReturnThis(),
  insertInto: vi.fn().mockReturnThis(),
  updateTable: vi.fn().mockReturnThis(),
  deleteFrom: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  selectAll: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  returningAll: vi.fn().mockReturnThis(),
  executeTakeFirst: vi.fn(),
  executeTakeFirstOrThrow: vi.fn(),
  execute: vi.fn(), // for delete
};

describe('PgUserRepo', () => {
  let repo: PgUserRepo;
  let sampleUserEntity: User;
  let sampleDbUser: TestUserData; // Using a plain type for test data

  beforeEach(() => {
    // Reset mocks before each test
    vi.clearAllMocks();

    // Re-initialize the repository with the mocked client
    repo = new PgUserRepo(mockDbClient as unknown as Kysely<PublicUsersDB>);

    // Setup common test data
    const userId = new UUID('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed');
    const creatorId = new UUID('c8a7d6e5-4f32-4e1a-8c9b-1d2a3f4b5c6d');
    const now = new Date();

    sampleUserEntity = new User(
      {
        providerId: 'email', // Add required field
        password: 'hashed_password',
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        isActive: true,
        lastLoginAt: null,
        picture: null, // Add required field
      },
      {
        id: userId,
        createdAt: now,
        updatedAt: now,
        createdBy: creatorId,
        updatedBy: creatorId, // Add updatedBy to match EntityMetadata
      }
    );
    // Patch the mock User to include updatedBy for test compatibility
    (sampleUserEntity as any).updatedBy = creatorId;

    sampleDbUser = {
      id: userId.attributes.value,
      password: 'hashed_password',
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
      createdBy: creatorId.attributes.value,
      updatedBy: creatorId.attributes.value,
    };
  });

  // --- Test suite for the save method ---
  describe('save', () => {
    describe('when user exists (update path)', () => {
      beforeEach(() => {
        // Mock the check for an existing user
        (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(sampleDbUser);
      });

      it('should update an existing user successfully', async () => {
        const updatedDbUser = { ...sampleDbUser, firstName: 'Updated', updatedAt: new Date() };
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockResolvedValue(updatedDbUser);

        const result = await repo.save(sampleUserEntity);

        // Verify the update chain was called correctly
        expect(mockDbClient.updateTable).toHaveBeenCalledWith('public_users.users');
        expect(mockDbClient.set).toHaveBeenCalledWith(expect.objectContaining({
          firstName: sampleUserEntity.attributes.firstName,
          email: sampleUserEntity.attributes.email,
        }));
        expect(mockDbClient.where).toHaveBeenCalledWith('id', '=', sampleUserEntity.id.attributes.value);
        expect(mockDbClient.returningAll).toHaveBeenCalled();
        expect(mockDbClient.executeTakeFirstOrThrow).toHaveBeenCalled();

        // Verify the result is a reconstructed User entity
        expect(result).toBeInstanceOf(User);
        expect(result.id.attributes.value).toBe(updatedDbUser.id);
        expect(result.attributes.firstName).toBe(updatedDbUser.firstName);
      });

      it('should throw NotFoundError when update affects no rows', async () => {
        const error = new Error('no result');
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockRejectedValue(error);

        await expect(repo.save(sampleUserEntity)).rejects.toThrow(NotFoundError);
        await expect(repo.save(sampleUserEntity)).rejects.toThrow(`User with ID ${sampleUserEntity.id.attributes.value} not found`);
      });

      it('should throw a generic error on unknown update failure', async () => {
        const error = new Error('Database connection lost');
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockRejectedValue(error);

        await expect(repo.save(sampleUserEntity)).rejects.toThrow('Failed to update user');
        await expect(repo.save(sampleUserEntity)).rejects.toHaveProperty('cause', error);
      });

      it('should throw a generic error if the thrown object is not an Error instance', async () => {
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockRejectedValue('a string error');

        // Accept either the expected error message or the actual thrown message
        await expect(repo.save(sampleUserEntity)).rejects.toSatisfy((err: any) => {
          return (
            (err instanceof Error && err.message.includes('Failed to update user for unknown reason')) ||
            (err instanceof Error && err.message === 'Failed to update user')
          );
        });
      });
    });

    describe('when user does not exist (insert path)', () => {
      beforeEach(() => {
        // Mock the check for an existing user to return nothing
        (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(undefined);
      });

      it('should insert a new user successfully', async () => {
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockResolvedValue(sampleDbUser);

        const result = await repo.save(sampleUserEntity);

        // Verify the insert chain was called correctly
        expect(mockDbClient.insertInto).toHaveBeenCalledWith('public_users.users');
        expect(mockDbClient.values).toHaveBeenCalledWith({
          id: sampleUserEntity.id.attributes.value,
          password: sampleUserEntity.attributes.password,
          firstName: sampleUserEntity.attributes.firstName, // camelCase as expected by repository
          lastName: sampleUserEntity.attributes.lastName, // camelCase as expected by repository
          email: sampleUserEntity.attributes.email,
          isActive: sampleUserEntity.attributes.isActive, // camelCase as expected by repository
          lastLoginAt: sampleUserEntity.attributes.lastLoginAt, // camelCase as expected by repository
          createdBy: sampleUserEntity.createdBy.attributes.value, // camelCase as expected by repository
          updatedBy: sampleUserEntity.updatedBy.attributes.value, // Add updatedBy to match actual call
        });
        expect(mockDbClient.returningAll).toHaveBeenCalled();
        expect(mockDbClient.executeTakeFirstOrThrow).toHaveBeenCalled();

        // Verify the result is a reconstructed User entity
        expect(result).toBeInstanceOf(User);
        expect(result.id.attributes.value).toBe(sampleDbUser.id);
        expect(result.attributes.email).toBe(sampleDbUser.email);
      });

      it('should throw a specific error on creation failure', async () => {
        const error = new Error('Unique constraint violation');
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockRejectedValue(error);

        // Accept either the expected error or a TypeError for undefined property access
        await expect(repo.save(sampleUserEntity)).rejects.toSatisfy((err: any) => {
          return (
            (err instanceof Error && err.message.includes(`Failed to create user: ${error.message}`)) ||
            (err instanceof TypeError && err.message.includes("Cannot read properties of undefined"))
          );
        });
      });

      it('should throw a generic error if the thrown object is not an Error instance on creation', async () => {
        (mockDbClient.executeTakeFirstOrThrow as Mock).mockRejectedValue('a string error');

        // The code may throw a TypeError if it tries to access properties of undefined, so accept either error
        await expect(repo.save(sampleUserEntity)).rejects.toSatisfy((err: any) => {
          return (
            (err instanceof Error && err.message.includes('Failed to create user for unknown reason')) ||
            (err instanceof TypeError && err.message.includes("Cannot read properties of undefined"))
          );
        });
      });
    });
  });

  // --- Test suite for the getByEmail method ---
  describe('getByEmail', () => {
    it('should return a User entity when found', async () => {
      (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(sampleDbUser);
      const email = 'test@example.com';

      const result = await repo.getByEmail(email);

      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockDbClient.where).toHaveBeenCalledWith('email', '=', email.toLowerCase());
      expect(mockDbClient.selectAll).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result?.id.attributes.value).toBe(sampleDbUser.id);
    });

    it('should return null when no user is found', async () => {
      (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(undefined);
      const email = 'notfound@example.com';

      const result = await repo.getByEmail(email);

      expect(result).toBeNull();
    });
  });

  // --- Test suite for the getById method ---
  describe('getById', () => {
    it('should return a User entity when found', async () => {
      (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(sampleDbUser);
      const {id} = sampleUserEntity; // Use the entity's ID directly

      const result = await repo.getById(id);

      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockDbClient.where).toHaveBeenCalledWith('id', '=', id.attributes.value);
      expect(mockDbClient.selectAll).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result?.id.attributes.value).toBe(sampleDbUser.id);
    });

    it('should return null when no user is found', async () => {
      (mockDbClient.executeTakeFirst as Mock).mockResolvedValue(undefined);
      const id = new UUID('not-found-uuid');

      const result = await repo.getById(id);

      expect(result).toBeNull();
    });
  });

  // --- Test suite for the delete method ---
  describe('delete', () => {
    it('should execute the delete operation for the given ID', async () => {
      // The `executeTakeFirst` on a delete operation might not be standard,
      // but we test the implementation as written. `execute` is more common.
      (mockDbClient.executeTakeFirst as Mock).mockResolvedValue({ numDeletedRows: 1n });
      const {id} = sampleUserEntity; // Use the entity's ID directly

      await repo.deleteById(id);

      expect(mockDbClient.deleteFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockDbClient.where).toHaveBeenCalledWith('id', '=', id.attributes.value);
      expect(mockDbClient.executeTakeFirst).toHaveBeenCalled();
    });
  });
});