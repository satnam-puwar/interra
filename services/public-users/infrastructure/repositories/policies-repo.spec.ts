import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { PoliciesTable } from '../database/schemas/policies-table';
import { PoliciesRepository } from './policies-repo';

// Mock Kysely query builder interface
interface MockQueryBuilder {
  selectFrom: MockedFunction<any>;
  selectAll: MockedFunction<any>;
  where: MockedFunction<any>;
  orderBy: MockedFunction<any>;
  limit: MockedFunction<any>;
  executeTakeFirst: MockedFunction<any>;
  execute: MockedFunction<any>;
}

describe('PoliciesRepository', () => {
  let mockDb: Kysely<PublicUsersDB>;
  let mockQueryBuilder: MockQueryBuilder;
  let policiesRepository: PoliciesRepository;

  const mockPolicy: PoliciesTable = {
    id: 1,
    type: 'privacy',
    version: 2,
    language: 'en',
    title: 'Privacy Policy',
    content: 'This is our privacy policy content...',
    last_updated_at: '2025-01-15T10:30:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-15T10:30:00Z',
  };

  const mockPolicies: PoliciesTable[] = [
    mockPolicy,
    {
      id: 2,
      type: 'terms',
      version: 1,
      language: 'en',
      title: 'Terms of Service',
      content: 'These are our terms of service...',
      last_updated_at: '2025-01-10T12:00:00Z',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-10T12:00:00Z',
    },
    {
      id: 3,
      type: 'privacy',
      version: 1,
      language: 'es',
      title: 'Política de Privacidad',
      content: 'Esta es nuestra política de privacidad...',
      last_updated_at: '2025-01-05T09:15:00Z',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-05T09:15:00Z',
    },
  ];

  beforeEach(() => {
    // Create mock query builder with chainable methods
    mockQueryBuilder = {
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      executeTakeFirst: vi.fn(),
      execute: vi.fn(),
    };

    // Mock the database instance
    mockDb = {
      selectFrom: vi.fn().mockReturnValue(mockQueryBuilder),
    } as any;

    // Create repository instance
    policiesRepository = new PoliciesRepository(mockDb);
  });

  describe('getLatestPolicy', () => {
    it('should return the latest policy for given type and default language', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicy);

      // Act
      const result = await policiesRepository.getLatestPolicy('privacy');

      // Assert
      expect(result).toEqual(mockPolicy);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', 'privacy');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'en');
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('version', 'desc');
      expect(mockQueryBuilder.limit).toHaveBeenCalledWith(1);
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });

    it('should return the latest policy for given type and specified language', async () => {
      // Arrange
      const spanishPolicy = mockPolicies.find(p => p.language === 'es');
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(spanishPolicy);

      // Act
      const result = await policiesRepository.getLatestPolicy('privacy', 'es');

      // Assert
      expect(result).toEqual(spanishPolicy);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', 'privacy');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'es');
    });

    it('should return undefined when no policy is found', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);

      // Act
      const result = await policiesRepository.getLatestPolicy('nonexistent');

      // Assert
      expect(result).toBeUndefined();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', 'nonexistent');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'en');
    });

    it('should handle database errors', async () => {
      // Arrange
      const dbError = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(dbError);

      // Act & Assert
      await expect(policiesRepository.getLatestPolicy('privacy'))
        .rejects.toThrow('Database connection failed');
    });

    it('should use correct query parameters for different policy types', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicy);

      // Act
      await policiesRepository.getLatestPolicy('terms', 'fr');

      // Assert
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', 'terms');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'fr');
    });

    it('should maintain method chaining in query builder', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicy);

      // Act
      await policiesRepository.getLatestPolicy('privacy');

      // Assert - Verify that each method returns 'this' for chaining
      expect(mockQueryBuilder.selectAll).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.where).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.orderBy).toHaveReturnedWith(mockQueryBuilder);
      expect(mockQueryBuilder.limit).toHaveReturnedWith(mockQueryBuilder);
    });
  });

  describe('getAllPolicies', () => {
    it('should return all policies from the database', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue(mockPolicies);

      // Act
      const result = await policiesRepository.getAllPolicies();

      // Assert
      expect(result).toEqual(mockPolicies);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });

    it('should return empty array when no policies exist', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue([]);

      // Act
      const result = await policiesRepository.getAllPolicies();

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should handle database errors', async () => {
      // Arrange
      const dbError = new Error('Database query failed');
      mockQueryBuilder.execute.mockRejectedValue(dbError);

      // Act & Assert
      await expect(policiesRepository.getAllPolicies())
        .rejects.toThrow('Database query failed');
    });

    it('should return policies with correct structure', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue(mockPolicies);

      // Act
      const result = await policiesRepository.getAllPolicies();

      // Assert
      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({
        id: expect.any(Number),
        type: expect.any(String),
        version: expect.any(Number),
        language: expect.any(String),
        title: expect.any(String),
        content: expect.any(String),
        last_updated_at: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });

    it('should not apply any filtering or ordering for getAllPolicies', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue(mockPolicies);

      // Act
      await policiesRepository.getAllPolicies();

      // Assert - Verify no where, orderBy, or limit methods are called
      expect(mockQueryBuilder.where).not.toHaveBeenCalled();
      expect(mockQueryBuilder.orderBy).not.toHaveBeenCalled();
      expect(mockQueryBuilder.limit).not.toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).not.toHaveBeenCalled();
    });
  });

  describe('constructor', () => {
    it('should create repository instance with database dependency', () => {
      // Act
      const repo = new PoliciesRepository(mockDb);

      // Assert
      expect(repo).toBeInstanceOf(PoliciesRepository);
    });
  });

  describe('integration scenarios', () => {
    it('should handle multiple calls with different parameters', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce(mockPolicies[0])
        .mockResolvedValueOnce(mockPolicies[2]);

      // Act
      const englishPolicy = await policiesRepository.getLatestPolicy('privacy', 'en');
      const spanishPolicy = await policiesRepository.getLatestPolicy('privacy', 'es');

      // Assert
      expect(englishPolicy).toEqual(mockPolicies[0]);
      expect(spanishPolicy).toEqual(mockPolicies[2]);
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalledTimes(2);
    });

    it('should handle mixed query types in sequence', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicy);
      mockQueryBuilder.execute.mockResolvedValue(mockPolicies);

      // Act
      const latestPolicy = await policiesRepository.getLatestPolicy('privacy');
      const allPolicies = await policiesRepository.getAllPolicies();

      // Assert
      expect(latestPolicy).toEqual(mockPolicy);
      expect(allPolicies).toEqual(mockPolicies);
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalledTimes(1);
      expect(mockQueryBuilder.execute).toHaveBeenCalledTimes(1);
    });
  });
});
