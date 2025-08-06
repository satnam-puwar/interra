import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { UserAttributes } from '../../domain/entities';
import { User } from '../../domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '../../../../lib/errors';
import { PgUserRepo } from './pg-user-repo';

// Mock Kysely query builder interface
interface MockQueryBuilder {
  insertInto: MockedFunction<any>;
  values: MockedFunction<any>;
  returningAll: MockedFunction<any>;
  executeTakeFirstOrThrow: MockedFunction<any>;
  selectFrom: MockedFunction<any>;
  selectAll: MockedFunction<any>;
  where: MockedFunction<any>;
  executeTakeFirst: MockedFunction<any>;
  updateTable: MockedFunction<any>;
  set: MockedFunction<any>;
  catch: MockedFunction<any>;
}

describe('PgUserRepo', () => {
  let mockDb: Kysely<PublicUsersDB>;
  let mockQueryBuilder: MockQueryBuilder;
  let userRepository: PgUserRepo;

  const mockUserAttributes: Omit<UserAttributes, 'isActive'> = {
    providerId: 'provider-123',
    password: 'hashedPassword123',
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe',
    lastLoginAt: new Date('2025-06-01T10:00:00Z'),
  };

  const mockUserDbRow = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    providerId: 'provider-123',
    password: 'hashedPassword123',
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe',
    isActive: true,
    lastLoginAt: new Date('2025-06-01T10:00:00Z'),
    createdAt: new Date('2025-06-01T09:00:00Z'),
    updatedAt: new Date('2025-06-01T09:00:00Z'),
    createdBy: '550e8400-e29b-41d4-a716-446655440001', // Add this for the mapToEntity tests
  };

  beforeEach(() => {
    // Create mock query builder
    mockQueryBuilder = {
      insertInto: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returningAll: vi.fn().mockReturnThis(),
      executeTakeFirstOrThrow: vi.fn(),
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      updateTable: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      catch: vi.fn().mockReturnThis(),
    };

    // Create mock database
    mockDb = {
      insertInto: vi.fn().mockReturnValue(mockQueryBuilder),
      selectFrom: vi.fn().mockReturnValue(mockQueryBuilder),
      updateTable: vi.fn().mockReturnValue(mockQueryBuilder),
    } as any;

    // Create repository instance
    userRepository = new PgUserRepo(mockDb);
  });

  describe('constructor', () => {
    it('should create repository instance with database dependency', () => {
      expect(userRepository).toBeInstanceOf(PgUserRepo);
      expect(userRepository['_client']).toBe(mockDb);
    });
  });

  describe('add', () => {
    it('should create a new user successfully', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);

      // Act
      const result = await userRepository.add(mockUserAttributes);

      // Assert
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        password: mockUserAttributes.password,
        email: mockUserAttributes.email,
        firstName: mockUserAttributes.firstName,
        lastName: mockUserAttributes.lastName,
        lastLoginAt: mockUserAttributes.lastLoginAt,
      });
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result.email).toBe(mockUserAttributes.email);
      expect(result.firstName).toBe(mockUserAttributes.firstName);
    });

    it('should handle database errors during user creation', async () => {
      // Arrange
      const error = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(error);

      // Act & Assert
      await expect(userRepository.add(mockUserAttributes)).rejects.toThrow('Database connection failed');
    });

    it('should omit isActive property from values', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.add(mockUserAttributes);

      // Assert
      expect(mockQueryBuilder.values).toHaveBeenCalledWith(
        expect.not.objectContaining({ isActive: expect.anything() })
      );
    });

    it('should include all required user attributes in values', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.add(mockUserAttributes);

      // Assert
      expect(mockQueryBuilder.values).toHaveBeenCalledWith({
        password: 'hashedPassword123',
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe',
        lastLoginAt: new Date('2025-06-01T10:00:00Z'),
      });
    });

    it('should maintain method chaining in create query', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.add(mockUserAttributes);

      // Assert
      expect(mockDb.insertInto).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.values).toHaveBeenCalled();
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
    });
  });

  describe('getByEmail', () => {
    it('should find user by email successfully', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act
      const result = await userRepository.getByEmail('test@example.com');

      // Assert
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', 'test@example.com');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result?.email).toBe('test@example.com');
    });

    it('should return null when user is not found', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      const result = await userRepository.getByEmail('nonexistent@example.com');

      // Assert
      expect(result).toBeNull();
    });

    it('should handle email case insensitivity', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.getByEmail('TEST@EXAMPLE.COM');

      // Assert
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('email', '=', 'test@example.com');
    });

    it('should handle database errors during email search', async () => {
      // Arrange
      const error = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(error);

      // Act & Assert
      await expect(userRepository.getByEmail('test@example.com')).rejects.toThrow('Database connection failed');
    });

    it('should maintain method chaining in email search query', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.getByEmail('test@example.com');

      // Assert
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.where).toHaveBeenCalled();
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });
  });

  describe('getById', () => {
    it('should find user by ID successfully', async () => {
      // Arrange
      const userId = '550e8400-e29b-41d4-a716-446655440000';
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act
      const result = await userRepository.getById(userId);

      // Assert
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', userId);
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result?.id.attributes.value).toBe(userId);
    });

    it('should return null when user is not found by ID', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      const result = await userRepository.getById('non-existent-id');

      // Assert
      expect(result).toBeNull();
    });

    it('should handle database errors during ID search', async () => {
      // Arrange
      const error = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(error);

      // Act & Assert
      await expect(userRepository.getById('test-id')).rejects.toThrow('Database connection failed');
    });

    it('should maintain method chaining in ID search query', async () => {
      // Arrange
      const userId = '550e8400-e29b-41d4-a716-446655440000';
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.getById(userId);

      // Assert
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.where).toHaveBeenCalled();
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });
  });

  describe('updateById', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    const updateAttributes: Partial<UserAttributes> = {
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'jane.smith@example.com',
    };

    it('should update user successfully', async () => {
      // Arrange
      const updatedUserDbRow = { ...mockUserDbRow, ...updateAttributes };
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(updatedUserDbRow);

      // Act
      const result = await userRepository.updateById(userId, updateAttributes);

      // Assert
      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        ...updateAttributes,
        updatedAt: expect.any(Date),
      });
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('id', '=', userId);
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
      expect(result).toBeInstanceOf(User);
      expect(result.firstName).toBe('Jane');
      expect(result.lastName).toBe('Smith');
    });

    it('should add updatedAt timestamp to set clause', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);
      const beforeUpdate = new Date();

      // Act
      await userRepository.updateById(userId, updateAttributes);

      // Assert
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        ...updateAttributes,
        updatedAt: expect.any(Date),
      });

      const setCall = mockQueryBuilder.set.mock.calls[0][0] as any;
      expect(setCall.updatedAt).toBeInstanceOf(Date);
      expect(setCall.updatedAt.getTime()).toBeGreaterThanOrEqual(beforeUpdate.getTime());
    });

    it('should handle NotFoundError when user does not exist', async () => {
      // Arrange
      const error = new Error('no result');
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(error);
      mockQueryBuilder.catch.mockImplementation((handler: any) => {
        return handler(error);
      });

      // Act & Assert
      await expect(userRepository.updateById(userId, updateAttributes)).rejects.toThrow(NotFoundError);
      await expect(userRepository.updateById(userId, updateAttributes)).rejects.toThrow(`User with ID ${userId} not found`);
    });

    it('should handle generic database errors during update', async () => {
      // Arrange
      const error = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(error);
      mockQueryBuilder.catch.mockImplementation((handler: any) => {
        return handler(error);
      });

      // Act & Assert
      await expect(userRepository.updateById(userId, updateAttributes)).rejects.toThrow('Failed to update user');
    });

    it('should handle unknown error types', async () => {
      // Arrange
      const unknownError = 'Unknown error';
      mockQueryBuilder.executeTakeFirstOrThrow.mockRejectedValue(unknownError);
      mockQueryBuilder.catch.mockImplementation((handler: any) => {
        return handler(unknownError);
      });

      // Act & Assert
      await expect(userRepository.updateById(userId, updateAttributes)).rejects.toThrow('Failed to update user for unknown reason');
    });

    it('should maintain method chaining in update query', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);

      // Act
      await userRepository.updateById(userId, updateAttributes);

      // Assert
      expect(mockDb.updateTable).toHaveBeenCalledWith('public_users.users');
      expect(mockQueryBuilder.set).toHaveBeenCalled();
      expect(mockQueryBuilder.where).toHaveBeenCalled();
      expect(mockQueryBuilder.returningAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirstOrThrow).toHaveBeenCalled();
    });
  });

  describe('mapToEntity (private method)', () => {
    it('should correctly map database row to User entity', () => {
      // Act
      const result = (PgUserRepo as any).mapToEntity(mockUserDbRow);

      // Assert
      expect(result).toBeInstanceOf(User);
      expect(result.email).toBe(mockUserDbRow.email);
      expect(result.firstName).toBe(mockUserDbRow.firstName);
      expect(result.lastName).toBe(mockUserDbRow.lastName);
      expect(result.isActive).toBe(mockUserDbRow.isActive);
      expect(result.id.attributes.value).toBe(mockUserDbRow.id);
      expect(result.createdAt).toBe(mockUserDbRow.createdAt);
      expect(result.updatedAt).toBe(mockUserDbRow.updatedAt);
      expect(result.createdBy.attributes.value).toBe(mockUserDbRow.createdBy);
    });

    it('should handle User entity with all attributes', () => {
      // Arrange
      const completeDbRow = {
        ...mockUserDbRow,
        providerId: 'provider-456',
        lastLoginAt: new Date('2025-06-02T15:30:00Z'),
      };

      // Act
      const result = (PgUserRepo as any).mapToEntity(completeDbRow);

      // Assert
      expect(result.attributes.providerId).toBe('provider-456');
      expect(result.attributes.lastLoginAt).toEqual(new Date('2025-06-02T15:30:00Z'));
    });

    it('should create proper UUID instances for id and createdBy', () => {
      // Act
      const result = (PgUserRepo as any).mapToEntity(mockUserDbRow);

      // Assert
      expect(result.id).toBeInstanceOf(UUID);
      expect(result.createdBy).toBeInstanceOf(UUID);
      expect(result.id.attributes.value).toBe(mockUserDbRow.id);
      expect(result.createdBy.attributes.value).toBe(mockUserDbRow.createdBy);
    });
  });

  describe('integration scenarios', () => {
    it('should handle complete user lifecycle', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(mockUserDbRow);
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockUserDbRow);

      // Act - Create user
      const createdUser = await userRepository.add(mockUserAttributes);
      
      // Act - Find by email
      const foundByEmail = await userRepository.getByEmail(mockUserAttributes.email);
      
      // Act - Find by ID
      const foundById = await userRepository.getById(createdUser.id.attributes.value);
      
      // Act - Update user
      const updatedUser = await userRepository.updateById(createdUser.id.attributes.value, { firstName: 'Updated' });

      // Assert
      expect(createdUser).toBeInstanceOf(User);
      expect(foundByEmail).toBeInstanceOf(User);
      expect(foundById).toBeInstanceOf(User);
      expect(updatedUser).toBeInstanceOf(User);
      expect(foundByEmail?.email).toBe(mockUserAttributes.email);
      expect(foundById?.id.attributes.value).toBe(createdUser.id.attributes.value);
    });

    it('should handle search operations with different parameters', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce(mockUserDbRow) // First call for email search
        .mockResolvedValueOnce(null) // Second call for non-existent email
        .mockResolvedValueOnce(mockUserDbRow) // Third call for ID search
        .mockResolvedValueOnce(null); // Fourth call for non-existent ID

      // Act & Assert
      const userByEmail = await userRepository.getByEmail('test@example.com');
      expect(userByEmail).toBeInstanceOf(User);

      const nonExistentByEmail = await userRepository.getByEmail('nonexistent@example.com');
      expect(nonExistentByEmail).toBeNull();

      const userById = await userRepository.getById('550e8400-e29b-41d4-a716-446655440000');
      expect(userById).toBeInstanceOf(User);

      const nonExistentById = await userRepository.getById('non-existent-id');
      expect(nonExistentById).toBeNull();
    });

    it('should handle edge cases with empty or invalid data', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act & Assert
      const resultEmptyEmail = await userRepository.getByEmail('');
      expect(resultEmptyEmail).toBeNull();

      const resultEmptyId = await userRepository.getById('');
      expect(resultEmptyId).toBeNull();

      const resultWhitespaceEmail = await userRepository.getByEmail('   ');
      expect(resultWhitespaceEmail).toBeNull();
    });

    it('should handle partial updates correctly', async () => {
      // Arrange
      const partialUpdate = { firstName: 'UpdatedFirst' };
      const updatedDbRow = { ...mockUserDbRow, ...partialUpdate };
      mockQueryBuilder.executeTakeFirstOrThrow.mockResolvedValue(updatedDbRow);

      // Act
      const result = await userRepository.updateById(mockUserDbRow.id, partialUpdate);

      // Assert
      expect(mockQueryBuilder.set).toHaveBeenCalledWith({
        firstName: 'UpdatedFirst',
        updatedAt: expect.any(Date),
      });
      expect(result.firstName).toBe('UpdatedFirst');
      expect(result.lastName).toBe(mockUserDbRow.lastName); // Should remain unchanged
    });
  });
});
