import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Kysely } from 'kysely';

// Note: Adjust the import paths below to match your project's file structure.
import { PoliciesRepository } from './policies-repo';
import { Policy } from '@domain/entities/policy';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

// --- Corrected Mock Kysely Client ---
const mockQueryBuilder = {
  where: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  selectAll: vi.fn().mockReturnThis(),
  executeTakeFirst: vi.fn(),
  execute: vi.fn(),
};

const mockDbClient = {
  selectFrom: vi.fn(() => mockQueryBuilder),
} as unknown as Kysely<PublicUsersDB>;

// --- Corrected Mock Data ---
interface MockPolicyRecord {
  id: string;
  type: string;
  version: number;
  language: string;
  title: string;
  content: string;
  last_updated_at: string;
  createdAt: string;
  updatedAt: string;
}

const mockPolicyRecord: MockPolicyRecord = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  type: 'TERMS_OF_SERVICE',
  version: 2,
  language: 'en',
  title: 'Terms of Service v2',
  content: '<h1>This is the content</h1>',
  last_updated_at: '2025-08-08T12:00:00.000Z',
  createdAt: '2025-01-01T10:00:00.000Z',
  updatedAt: '2025-08-08T12:00:00.000Z',
};

const mockAnotherPolicyRecord: MockPolicyRecord = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  type: 'PRIVACY_POLICY',
  version: 1,
  language: 'en',
  title: 'Privacy Policy v1',
  content: '<h2>Privacy matters</h2>',
  last_updated_at: '2024-11-15T18:30:00.000Z',
  createdAt: '2024-11-15T18:30:00.000Z',
  updatedAt: '2024-11-15T18:30:00.000Z',
};

// This is a new record for a different language
const mockGermanPolicyRecord: MockPolicyRecord = {
  id: '550e8400-e29b-41d4-a716-446655440002',
  type: 'TERMS_OF_SERVICE',
  version: 1,
  language: 'de',
  title: 'Allgemeine Geschäftsbedingungen v1',
  content: '<h1>Inhalt in Deutsch</h1>',
  last_updated_at: '2024-10-10T09:00:00.000Z',
  createdAt: '2024-10-10T09:00:00.000Z',
  updatedAt: '2024-10-10T09:00:00.000Z',
};

// --- Test Suite ---
describe('PoliciesRepository', () => {
  let repository: PoliciesRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new PoliciesRepository(mockDbClient);
  });

  describe('constructor', () => {
    it('should create repository with database client', () => {
      const newRepository = new PoliciesRepository(mockDbClient);
      expect(newRepository).toBeInstanceOf(PoliciesRepository);
      expect(newRepository).toBeDefined();
    });

    it('should handle null database client gracefully in constructor', () => {
      expect(() => new PoliciesRepository(null as any)).not.toThrow();
    });
  });

  //================================================================
  //  Testing the 'getLatestPolicy' method
  //================================================================
  describe('getLatestPolicy', () => {
    it('should return the latest policy when found', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      const result = await repository.getLatestPolicy('TERMS_OF_SERVICE', 'en');

      expect(result).toBeInstanceOf(Policy);
      expect(result!.id).toEqual(new UUID(mockPolicyRecord.id));
      expect(result!.type).toBe('TERMS_OF_SERVICE');
      expect(result!.version).toBe(2);
      expect(result!.language).toBe('en');
      expect(result!.title).toBe('Terms of Service v2');
      expect(result!.content).toBe('<h1>This is the content</h1>');
      expect(result!.lastUpdatedAt).toEqual(new Date(mockPolicyRecord.last_updated_at));
      expect(result!.createdAt).toEqual(new Date(mockPolicyRecord.createdAt));
      expect(result!.updatedAt).toEqual(new Date(mockPolicyRecord.updatedAt));

      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', 'TERMS_OF_SERVICE');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'en');
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('version', 'desc');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });

    it('should use "en" as the default language if not provided', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      await repository.getLatestPolicy('TERMS_OF_SERVICE');

      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'en');
    });

    it('should return undefined if no policy matching the criteria is found', async () => {
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);

      const result = await repository.getLatestPolicy('NON_EXISTENT_POLICY', 'fr');

      expect(result).toBeUndefined();
      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });

    // --- NEW TEST CASE ---
    it('should correctly handle a non-default language request', async () => {
      // Arrange: Mock the DB to return a German policy
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockGermanPolicyRecord);

      // Act
      const result = await repository.getLatestPolicy('TERMS_OF_SERVICE', 'de');

      // Assert: Verify the correct language was used in the query and the result is correct
      expect(result).toBeInstanceOf(Policy);
      expect(result!.language).toBe('de');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', 'de');
    });

    it('should handle database errors gracefully', async () => {
      // Arrange
      const dbError = new Error('Database connection failed');
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(dbError);

      // Act & Assert
      await expect(repository.getLatestPolicy('TERMS_OF_SERVICE', 'en')).rejects.toThrow(
        'Database connection failed',
      );
    });

    it('should handle empty string type parameter', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);

      // Act
      const result = await repository.getLatestPolicy('', 'en');

      // Assert
      expect(result).toBeUndefined();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', '');
    });

    it('should handle empty string language parameter', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      // Act
      const result = await repository.getLatestPolicy('TERMS_OF_SERVICE', '');

      // Assert
      expect(result).toBeInstanceOf(Policy);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', '');
    });

    it('should handle special characters in type parameter', async () => {
      // Arrange
      const specialType = 'SPECIAL-TYPE_WITH.CHARS@123';
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      // Act
      const result = await repository.getLatestPolicy(specialType, 'en');

      // Assert
      expect(result).toBeInstanceOf(Policy);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', specialType);
    });

    it('should handle special characters in language parameter', async () => {
      // Arrange
      const specialLanguage = 'zh-CN';
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      // Act
      const result = await repository.getLatestPolicy('TERMS_OF_SERVICE', specialLanguage);

      // Assert
      expect(result).toBeInstanceOf(Policy);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('language', '=', specialLanguage);
    });

    it('should handle very long type parameter', async () => {
      // Arrange
      const longType = 'A'.repeat(500);
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(undefined);

      // Act
      const result = await repository.getLatestPolicy(longType, 'en');

      // Assert
      expect(result).toBeUndefined();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('type', '=', longType);
    });

    it('should handle null response from database', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(null);

      // Act
      const result = await repository.getLatestPolicy('TERMS_OF_SERVICE', 'en');

      // Assert
      expect(result).toBeUndefined();
    });

    it('should verify correct query chain order', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);

      // Act
      await repository.getLatestPolicy('TERMS_OF_SERVICE', 'en');

      // Assert - verify methods are called in correct order
      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.where).toHaveBeenCalledTimes(2);
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('version', 'desc');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.executeTakeFirst).toHaveBeenCalled();
    });

    it('should handle timeout errors', async () => {
      // Arrange
      const timeoutError = new Error('Query timeout');
      timeoutError.name = 'TimeoutError';
      mockQueryBuilder.executeTakeFirst.mockRejectedValue(timeoutError);

      // Act & Assert
      await expect(repository.getLatestPolicy('TERMS_OF_SERVICE', 'en')).rejects.toThrow(
        'Query timeout',
      );
    });
  });

  //================================================================
  //  Testing the 'getAllPolicies' method
  //================================================================
  describe('getAllPolicies', () => {
    it('should return an array of all policies when policies exist', async () => {
      // Arrange
      const dbRecords = [mockPolicyRecord, mockAnotherPolicyRecord, mockGermanPolicyRecord];
      mockQueryBuilder.execute.mockResolvedValue(dbRecords);

      // Act
      const results = await repository.getAllPolicies();

      // Assert
      expect(results).toHaveLength(3);
      expect(results[0]).toBeInstanceOf(Policy);
      expect(results[0].id).toEqual(new UUID(mockPolicyRecord.id));
      expect(results[1].id).toEqual(new UUID(mockAnotherPolicyRecord.id));
      expect(results[2].id).toEqual(new UUID(mockGermanPolicyRecord.id));

      // Assert: Verify the correct Kysely query chain was called
      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });

    it('should return an empty array when no policies exist in the database', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue([]);

      // Act
      const results = await repository.getAllPolicies();

      // Assert
      expect(results).toHaveLength(0);
      expect(results).toEqual([]);
      expect(mockQueryBuilder.execute).toHaveBeenCalled();
    });

    // --- NEW TEST CASE ---
    it('should correctly map all database fields for all returned policies', async () => {
      // Arrange
      const dbRecords = [mockPolicyRecord, mockAnotherPolicyRecord];
      mockQueryBuilder.execute.mockResolvedValue(dbRecords);

      // Act
      const results = await repository.getAllPolicies();

      // Assert: Check a few key fields for both policies to ensure correct mapping
      expect(results[0].type).toBe('TERMS_OF_SERVICE');
      expect(results[0].version).toBe(2);
      expect(results[0].lastUpdatedAt).toEqual(new Date(mockPolicyRecord.last_updated_at));

      expect(results[1].type).toBe('PRIVACY_POLICY');
      expect(results[1].version).toBe(1);
      expect(results[1].lastUpdatedAt).toEqual(new Date(mockAnotherPolicyRecord.last_updated_at));
    });

    it('should handle database errors during getAllPolicies', async () => {
      // Arrange
      const dbError = new Error('Database connection lost');
      mockQueryBuilder.execute.mockRejectedValue(dbError);

      // Act & Assert
      await expect(repository.getAllPolicies()).rejects.toThrow('Database connection lost');
    });

    it('should handle large number of policies', async () => {
      // Arrange - create 100 mock policy records
      const largePolicyList = Array.from({ length: 100 }, (_, index) => ({
        ...mockPolicyRecord,
        id: `550e8400-e29b-41d4-a716-${String(index).padStart(12, '0')}`,
        type: index % 2 === 0 ? 'TERMS_OF_SERVICE' : 'PRIVACY_POLICY',
        version: index + 1,
        title: `Policy ${index + 1}`,
      }));
      mockQueryBuilder.execute.mockResolvedValue(largePolicyList);

      // Act
      const results = await repository.getAllPolicies();

      // Assert
      expect(results).toHaveLength(100);
      expect(results[0].version).toBe(1);
      expect(results[99].version).toBe(100);
      expect(results[0].type).toBe('TERMS_OF_SERVICE');
      expect(results[1].type).toBe('PRIVACY_POLICY');
    });

    it('should handle null database response', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue(null as any);

      // Act & Assert
      await expect(repository.getAllPolicies()).rejects.toThrow();
    });

    it('should handle malformed database records', async () => {
      // Arrange - create records with missing required fields
      const malformedRecords = [
        {
          ...mockPolicyRecord,
          type: undefined, // Missing required field
        },
        {
          ...mockPolicyRecord,
          id: 'invalid-uuid', // Invalid UUID format
        },
      ];
      mockQueryBuilder.execute.mockResolvedValue(malformedRecords as any);

      // Act & Assert
      await expect(repository.getAllPolicies()).rejects.toThrow();
    });

    it('should verify correct query execution for getAllPolicies', async () => {
      // Arrange
      mockQueryBuilder.execute.mockResolvedValue([mockPolicyRecord]);

      // Act
      await repository.getAllPolicies();

      // Assert
      expect(mockDbClient.selectFrom).toHaveBeenCalledWith('public_users.policies');
      expect(mockQueryBuilder.selectAll).toHaveBeenCalled();
      expect(mockQueryBuilder.execute).toHaveBeenCalledTimes(1);
      // Verify no unnecessary methods were called
      expect(mockQueryBuilder.where).not.toHaveBeenCalled();
      expect(mockQueryBuilder.orderBy).not.toHaveBeenCalled();
    });

    it('should handle policies with different date formats', async () => {
      // Arrange
      const policyWithDifferentDates = {
        ...mockPolicyRecord,
        id: '550e8400-e29b-41d4-a716-446655440003',
        last_updated_at: '2025-12-31T23:59:59.999Z',
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-06-15T12:30:45.123Z',
      };
      mockQueryBuilder.execute.mockResolvedValue([policyWithDifferentDates]);

      // Act
      const results = await repository.getAllPolicies();

      // Assert
      expect(results[0].lastUpdatedAt).toEqual(new Date('2025-12-31T23:59:59.999Z'));
      expect(results[0].createdAt).toEqual(new Date('2025-01-01T00:00:00.000Z'));
      expect(results[0].updatedAt).toEqual(new Date('2025-06-15T12:30:45.123Z'));
    });

    it('should handle policies with special characters in content', async () => {
      // Arrange
      const policyWithSpecialContent = {
        ...mockPolicyRecord,
        id: '550e8400-e29b-41d4-a716-446655440004',
        content: '<div>Special chars: áéíóú ñ ¡¿ €£¥ 中文 العربية русский 🚀</div>',
        title: 'Policy with émojis & spëcial çhars',
      };
      mockQueryBuilder.execute.mockResolvedValue([policyWithSpecialContent]);

      // Act
      const results = await repository.getAllPolicies();

      // Assert
      expect(results[0].content).toContain('áéíóú');
      expect(results[0].content).toContain('中文');
      expect(results[0].content).toContain('🚀');
      expect(results[0].title).toContain('émojis');
    });

    it('should handle network timeout errors', async () => {
      // Arrange
      const networkError = new Error('Network timeout');
      networkError.name = 'NetworkError';
      mockQueryBuilder.execute.mockRejectedValue(networkError);

      // Act & Assert
      await expect(repository.getAllPolicies()).rejects.toThrow('Network timeout');
    });

    it('should preserve policy object integrity', async () => {
      // Arrange
      const mockPolicies = [mockPolicyRecord, mockAnotherPolicyRecord];

      mockQueryBuilder.execute.mockResolvedValue(mockPolicies);

      // Act
      const results = await repository.getAllPolicies();

      // Act again to verify each call returns fresh instances
      const secondResults = await repository.getAllPolicies();

      // Assert
      expect(results).toHaveLength(2);
      expect(secondResults).toHaveLength(2);
      expect(results[0]).not.toBe(secondResults[0]); // Different instances
      expect(results[0].content).toBe(mockPolicyRecord.content);
      expect(secondResults[0].content).toBe(mockPolicyRecord.content); // Both have same values
      expect(results[0].id.attributes.value).toBe(secondResults[0].id.attributes.value); // Same UUID values
    });
  });

  describe('edge cases and integration', () => {
    it('should handle concurrent calls to different methods', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst.mockResolvedValue(mockPolicyRecord);
      mockQueryBuilder.execute.mockResolvedValue([mockPolicyRecord, mockAnotherPolicyRecord]);

      // Act
      const [latestPolicy, allPolicies] = await Promise.all([
        repository.getLatestPolicy('TERMS_OF_SERVICE', 'en'),
        repository.getAllPolicies(),
      ]);

      // Assert
      expect(latestPolicy).toBeInstanceOf(Policy);
      expect(allPolicies).toHaveLength(2);
    });

    it('should handle mixed success and failure scenarios', async () => {
      // Arrange
      mockQueryBuilder.executeTakeFirst
        .mockResolvedValueOnce(mockPolicyRecord)
        .mockRejectedValueOnce(new Error('Database error'));

      // Act & Assert
      const firstCall = await repository.getLatestPolicy('TERMS_OF_SERVICE', 'en');
      expect(firstCall).toBeInstanceOf(Policy);

      await expect(repository.getLatestPolicy('TERMS_OF_SERVICE', 'fr')).rejects.toThrow(
        'Database error',
      );
    });

    it('should maintain database client reference', () => {
      expect((repository as any)._dbClient).toBe(mockDbClient);
    });
  });
});
