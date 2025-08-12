import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { PoliciesService } from './policies';
import type { PoliciesRepository } from '@infrastructure/repositories/policies-repo';
import { Policy } from '@domain/entities/policy';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper to create a Policy domain object
function createMockPolicy(
  attrs?: Partial<ConstructorParameters<typeof Policy>[0]> & Partial<ConstructorParameters<typeof Policy>[1]>
): Policy {
  return new Policy(
    {
      type: attrs?.type ?? 'privacy',
      version: attrs?.version ?? 1,
      language: attrs?.language ?? 'en',
      title: attrs?.title ?? 'Privacy Policy',
      content: attrs?.content ?? 'Privacy policy content',
      lastUpdatedAt: attrs?.lastUpdatedAt ?? new Date(),
    },
    {
      id: attrs?.id ?? new UUID('92bc0af3-b882-4bb4-a69c-36dca2a20de4'),
      createdAt: attrs?.createdAt ?? new Date(),
      updatedAt: attrs?.updatedAt ?? new Date(),
      createdBy: attrs?.createdBy ?? new UUID('00000000-0000-0000-0000-000000000000'),
      updatedBy: attrs?.updatedBy ?? new UUID('00000000-0000-0000-0000-000000000000'),
    }
  );
}

const mockPolicy = createMockPolicy();
const mockPolicies = [
  mockPolicy,
  createMockPolicy({
    id: new UUID('2b2c0af3-b882-4bb4-a69c-36dca2a20de4'),
    type: 'terms',
    title: 'Terms and Conditions',
    content: 'Terms and conditions',
  }),
];

// Mock repository
function mockPoliciesRepo(): MockedObject<PoliciesRepository> {
  return {
    getLatestPolicy: vi.fn(),
    getAllPolicies: vi.fn(),
  } as any;
}

describe('PoliciesService', () => {
  let policiesRepo: MockedObject<PoliciesRepository>;
  let service: PoliciesService;

  beforeEach(() => {
    policiesRepo = mockPoliciesRepo();
    service = new PoliciesService(policiesRepo);
  });

  describe('getLatestPolicy', () => {
    it('should return the latest policy for given type and language', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(mockPolicy);

      // Act
      const result = await service.getLatestPolicy('privacy', 'en');

      // Assert
      expect(result).toEqual(mockPolicy);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });
    it('should use default language when not specified', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(mockPolicy);

      // Act
      const result = await service.getLatestPolicy('privacy');

      // Assert
      expect(result).toEqual(mockPolicy);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });
    it('should return undefined if policy is not found', async () => {
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);
      const result = await service.getLatestPolicy('terms', 'es');
      expect(result).toBeUndefined();
    });
    it('should return undefined when policy not found', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);

      // Act
      const result = await service.getLatestPolicy('nonexistent', 'en');

      // Assert
      expect(result).toBeUndefined();
    });

    it('should handle repository errors', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockRejectedValue(new Error('Database error'));

      // Act & Assert
      await expect(service.getLatestPolicy('privacy', 'en')).rejects.toThrow('Database error');
    });
  });

  describe('getAllPolicies', () => {
    it('should return all policies', async () => {
      // Arrange
      policiesRepo.getAllPolicies.mockResolvedValue(mockPolicies);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toEqual(mockPolicies);
      expect(policiesRepo.getAllPolicies).toHaveBeenCalled();
    });

    it('should return empty array when no policies exist', async () => {
      // Arrange
      policiesRepo.getAllPolicies.mockResolvedValue([]);

      // Act
      const result = await service.getAllPolicies();


      expect(result).toEqual([]);
    });
    it('should return all policies', async () => {
      const samplePolicies = [
        createMockPolicy({ id: new UUID('1b2c0af3-b882-4bb4-a69c-36dca2a20de4'), type: 'privacy' }),
        createMockPolicy({ id: new UUID('2b2c0af3-b882-4bb4-a69c-36dca2a20de4'), type: 'terms' }),
      ];
      policiesRepo.getAllPolicies.mockResolvedValue(samplePolicies);
      const result = await service.getAllPolicies();
      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('privacy');
    });
    it('should handle repository errors', async () => {
      policiesRepo.getAllPolicies.mockRejectedValue(new Error('Database error'));
      await expect(service.getAllPolicies()).rejects.toThrow('Database error');
    });
  });
});