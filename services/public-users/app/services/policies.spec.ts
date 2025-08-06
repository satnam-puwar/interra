import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { PoliciesService } from './policies';
import type { PoliciesRepository, PoliciesTable } from '@infrastructure/repositories/policies-repo';

// Mock data
const mockPolicy: PoliciesTable = {
  id: '1',
  type: 'privacy',
  language: 'en',
  content: 'Privacy policy content',
  version: '1.0.0',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const mockPolicies: PoliciesTable[] = [
  mockPolicy,
  {
    id: '2',
    type: 'terms',
    language: 'en',
    content: 'Terms and conditions',
    version: '1.0.0',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Mock repository
function mockPoliciesRepo(): MockedObject<PoliciesRepository> {
  return {
    getLatestPolicy: vi.fn(),
    getAllPolicies: vi.fn(),
  };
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
    it('should fetch latest policy with default language', async () => {
      const mockRepo = {
        getLatestPolicy: vi.fn().mockResolvedValue({ id: '123', type: 'privacy', language: 'en' }),
        getAllPolicies: vi.fn()
      };
      const service = new PoliciesService(mockRepo as any);
      const result = await service.getLatestPolicy('privacy');

      expect(mockRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
      expect(result?.type).toBe('privacy');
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
      const mockRepo = {
        getLatestPolicy: vi.fn().mockResolvedValue(undefined),
        getAllPolicies: vi.fn()
      };
      const service = new PoliciesService(mockRepo as any);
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

      // Assert
      expect(result).toEqual([]);
    });
    it('should return all policies', async () => {
      const samplePolicies = [
        { id: '1', type: 'privacy', language: 'en' },
        { id: '2', type: 'terms', language: 'en' }
      ];
      const mockRepo = {
        getAllPolicies: vi.fn().mockResolvedValue(samplePolicies),
        getLatestPolicy: vi.fn()
      };
      const service = new PoliciesService(mockRepo as any);
      const result = await service.getAllPolicies();

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('privacy');
    });
    it('should handle repository errors', async () => {
      // Arrange
      policiesRepo.getAllPolicies.mockRejectedValue(new Error('Database error'));

      // Act & Assert
      await expect(service.getAllPolicies()).rejects.toThrow('Database error');
    });
  });
});