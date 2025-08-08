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
  });
});