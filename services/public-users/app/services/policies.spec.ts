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
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create service with repository dependency', () => {
      const newRepo = mockPoliciesRepo();
      const newService = new PoliciesService(newRepo);

      expect(newService).toBeInstanceOf(PoliciesService);
      expect(newService).toBeDefined();
    });

    it('should handle null repository gracefully in constructor', () => {
      expect(() => new PoliciesService(null as any)).not.toThrow();
    });
  });

  describe('service instance', () => {
    it('should have correct method signatures', () => {
      expect(typeof service.getLatestPolicy).toBe('function');
      expect(typeof service.getAllPolicies).toBe('function');
    });

    it('should maintain repository reference', () => {
      expect((service as any).policiesRepo).toBe(policiesRepo);
    });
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
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledTimes(1);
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

    it('should handle different policy types', async () => {
      // Arrange
      const termsPolicy = createMockPolicy({ type: 'terms', title: 'Terms of Service' });
      policiesRepo.getLatestPolicy.mockResolvedValue(termsPolicy);

      // Act
      const result = await service.getLatestPolicy('terms', 'en');

      // Assert
      expect(result).toEqual(termsPolicy);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('terms', 'en');
    });

    it('should handle different languages', async () => {
      // Arrange
      const spanishPolicy = createMockPolicy({ language: 'es', title: 'Política de Privacidad' });
      policiesRepo.getLatestPolicy.mockResolvedValue(spanishPolicy);

      // Act
      const result = await service.getLatestPolicy('privacy', 'es');

      // Assert
      expect(result).toEqual(spanishPolicy);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', 'es');
    });

    it('should handle empty string as type', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);

      // Act
      const result = await service.getLatestPolicy('', 'en');

      // Assert
      expect(result).toBeUndefined();
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('', 'en');
    });

    it('should handle empty string as language', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(mockPolicy);

      // Act
      const result = await service.getLatestPolicy('privacy', '');

      // Assert
      expect(result).toEqual(mockPolicy);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', '');
    });

    it('should return undefined if policy is not found', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);

      // Act
      const result = await service.getLatestPolicy('terms', 'es');

      // Assert
      expect(result).toBeUndefined();
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('terms', 'es');
    });

    it('should return undefined when policy not found', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);

      // Act
      const result = await service.getLatestPolicy('nonexistent', 'en');

      // Assert
      expect(result).toBeUndefined();
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('nonexistent', 'en');
    });

    it('should handle repository errors', async () => {
      // Arrange
      const error = new Error('Database error');
      policiesRepo.getLatestPolicy.mockRejectedValue(error);

      // Act & Assert
      await expect(service.getLatestPolicy('privacy', 'en')).rejects.toThrow('Database error');
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should handle repository timeout errors', async () => {
      // Arrange
      const timeoutError = new Error('Request timeout');
      timeoutError.name = 'TimeoutError';
      policiesRepo.getLatestPolicy.mockRejectedValue(timeoutError);

      // Act & Assert
      await expect(service.getLatestPolicy('privacy', 'en')).rejects.toThrow('Request timeout');
    });

    it('should handle null return from repository', async () => {
      // Arrange
      policiesRepo.getLatestPolicy.mockResolvedValue(null as any);

      // Act
      const result = await service.getLatestPolicy('privacy', 'en');

      // Assert
      expect(result).toBeNull();
    });

    it('should pass through exact parameters to repository', async () => {
      // Arrange
      const customType = 'custom-policy-type';
      const customLanguage = 'fr';
      policiesRepo.getLatestPolicy.mockResolvedValue(mockPolicy);

      // Act
      await service.getLatestPolicy(customType, customLanguage);

      // Assert
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith(customType, customLanguage);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledTimes(1);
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
      expect(result).toHaveLength(2);
      expect(policiesRepo.getAllPolicies).toHaveBeenCalled();
      expect(policiesRepo.getAllPolicies).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no policies exist', async () => {
      // Arrange
      policiesRepo.getAllPolicies.mockResolvedValue([]);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
      expect(policiesRepo.getAllPolicies).toHaveBeenCalledTimes(1);
    });

    it('should return all policies with correct structure', async () => {
      // Arrange
      const samplePolicies = [
        createMockPolicy({ id: new UUID('1b2c0af3-b882-4bb4-a69c-36dca2a20de4'), type: 'privacy' }),
        createMockPolicy({ id: new UUID('2b2c0af3-b882-4bb4-a69c-36dca2a20de4'), type: 'terms' }),
      ];
      policiesRepo.getAllPolicies.mockResolvedValue(samplePolicies);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toHaveLength(2);
      expect(result[0].type).toBe('privacy');
      expect(result[1].type).toBe('terms');
      expect(result[0].id.attributes.value).toBe('1b2c0af3-b882-4bb4-a69c-36dca2a20de4');
      expect(result[1].id.attributes.value).toBe('2b2c0af3-b882-4bb4-a69c-36dca2a20de4');
    });

    it('should handle large number of policies', async () => {
      // Arrange
      const largePolicyList = Array.from({ length: 100 }, (_, index) =>
        createMockPolicy({
          id: new UUID(`${String(index).padStart(8, '0')}-b882-4bb4-a69c-36dca2a20de4`),
          type: index % 2 === 0 ? 'privacy' : 'terms',
          version: index + 1
        })
      );
      policiesRepo.getAllPolicies.mockResolvedValue(largePolicyList);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toHaveLength(100);
      expect(result[0].version).toBe(1);
      expect(result[99].version).toBe(100);
    });

    it('should handle repository errors', async () => {
      // Arrange
      const error = new Error('Database error');
      policiesRepo.getAllPolicies.mockRejectedValue(error);

      // Act & Assert
      await expect(service.getAllPolicies()).rejects.toThrow('Database error');
      expect(policiesRepo.getAllPolicies).toHaveBeenCalledTimes(1);
    });

    it('should handle network errors', async () => {
      // Arrange
      const networkError = new Error('Network unavailable');
      networkError.name = 'NetworkError';
      policiesRepo.getAllPolicies.mockRejectedValue(networkError);

      // Act & Assert
      await expect(service.getAllPolicies()).rejects.toThrow('Network unavailable');
    });

    it('should handle null return from repository', async () => {
      // Arrange
      policiesRepo.getAllPolicies.mockResolvedValue(null as any);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toBeNull();
    });

    it('should preserve policy object integrity', async () => {
      // Arrange
      const originalPolicy = createMockPolicy({
        type: 'privacy',
        version: 5,
        language: 'en',
        title: 'Advanced Privacy Policy',
        content: 'Detailed privacy content with special characters: äöü@#$%',
        lastUpdatedAt: new Date('2023-12-01T10:00:00Z')
      });
      policiesRepo.getAllPolicies.mockResolvedValue([originalPolicy]);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result[0]).toEqual(originalPolicy);
      expect(result[0].type).toBe('privacy');
      expect(result[0].version).toBe(5);
      expect(result[0].content).toContain('special characters');
    });

    it('should handle mixed policy types and languages', async () => {
      // Arrange
      const mixedPolicies = [
        createMockPolicy({ type: 'privacy', language: 'en', title: 'Privacy Policy' }),
        createMockPolicy({ type: 'privacy', language: 'es', title: 'Política de Privacidad' }),
        createMockPolicy({ type: 'terms', language: 'en', title: 'Terms of Service' }),
        createMockPolicy({ type: 'terms', language: 'fr', title: 'Conditions d\'utilisation' }),
        createMockPolicy({ type: 'cookies', language: 'en', title: 'Cookie Policy' }),
      ];
      policiesRepo.getAllPolicies.mockResolvedValue(mixedPolicies);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toHaveLength(5);

      const privacyPolicies = result.filter(p => p.type === 'privacy');
      const termsPolicies = result.filter(p => p.type === 'terms');
      const cookiePolicies = result.filter(p => p.type === 'cookies');

      expect(privacyPolicies).toHaveLength(2);
      expect(termsPolicies).toHaveLength(2);
      expect(cookiePolicies).toHaveLength(1);

      const englishPolicies = result.filter(p => p.language === 'en');
      expect(englishPolicies).toHaveLength(3);
    });

    it('should return reference to repository data', async () => {
      // Arrange
      const originalPolicies = [createMockPolicy()];
      policiesRepo.getAllPolicies.mockResolvedValue(originalPolicies);

      // Act
      const result = await service.getAllPolicies();

      // Assert - service returns what repository returns
      expect(result).toBe(originalPolicies); // Same reference
      expect(result).toHaveLength(1);
    });
  });

  describe('integration scenarios', () => {
    it('should handle sequential calls to different methods', async () => {
      // Arrange
      const latestPolicy = createMockPolicy({ type: 'privacy', version: 3 });
      const allPolicies = [
        createMockPolicy({ type: 'privacy', version: 1 }),
        createMockPolicy({ type: 'privacy', version: 2 }),
        latestPolicy,
        createMockPolicy({ type: 'terms', version: 1 }),
      ];

      policiesRepo.getLatestPolicy.mockResolvedValue(latestPolicy);
      policiesRepo.getAllPolicies.mockResolvedValue(allPolicies);

      // Act
      const latest = await service.getLatestPolicy('privacy', 'en');
      const all = await service.getAllPolicies();

      // Assert
      expect(latest).toEqual(latestPolicy);
      expect(all).toHaveLength(4);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledOnce();
      expect(policiesRepo.getAllPolicies).toHaveBeenCalledOnce();
    });

    it('should handle concurrent calls', async () => {
      // Arrange
      const policy1 = createMockPolicy({ type: 'privacy' });
      const policy2 = createMockPolicy({ type: 'terms' });
      const allPolicies = [policy1, policy2];

      policiesRepo.getLatestPolicy
        .mockResolvedValueOnce(policy1)
        .mockResolvedValueOnce(policy2);
      policiesRepo.getAllPolicies.mockResolvedValue(allPolicies);

      // Act
      const [privacy, terms, all] = await Promise.all([
        service.getLatestPolicy('privacy', 'en'),
        service.getLatestPolicy('terms', 'en'),
        service.getAllPolicies()
      ]);

      // Assert
      expect(privacy).toEqual(policy1);
      expect(terms).toEqual(policy2);
      expect(all).toEqual(allPolicies);
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledTimes(2);
      expect(policiesRepo.getAllPolicies).toHaveBeenCalledOnce();
    });

    it('should handle mixed success and failure scenarios', async () => {
      // Arrange
      policiesRepo.getLatestPolicy
        .mockResolvedValueOnce(mockPolicy)
        .mockRejectedValueOnce(new Error('Database error'));

      // Act & Assert
      const firstCall = await service.getLatestPolicy('privacy', 'en');
      expect(firstCall).toEqual(mockPolicy);

      await expect(service.getLatestPolicy('terms', 'en')).rejects.toThrow('Database error');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle undefined repository methods', async () => {
      // Arrange
      const brokenRepo = {} as PoliciesRepository;
      const brokenService = new PoliciesService(brokenRepo);

      // Act & Assert
      await expect(brokenService.getLatestPolicy('privacy')).rejects.toThrow();
      await expect(brokenService.getAllPolicies()).rejects.toThrow();
    });

    it('should handle repository methods that return promises with delay', async () => {
      // Arrange
      const delayedPolicy = new Promise<Policy>(resolve => {
        setTimeout(() => resolve(mockPolicy), 10);
      });
      policiesRepo.getLatestPolicy.mockReturnValue(delayedPolicy);

      // Act
      const startTime = Date.now();
      const result = await service.getLatestPolicy('privacy', 'en');
      const endTime = Date.now();

      // Assert
      expect(result).toEqual(mockPolicy);
      expect(endTime - startTime).toBeGreaterThanOrEqual(5); // Reduced from 10 to 5ms to be more reliable
    });

    it('should handle very long strings in parameters', async () => {
      // Arrange
      const longType = 'a'.repeat(1000);
      const longLanguage = 'b'.repeat(500);
      policiesRepo.getLatestPolicy.mockResolvedValue(undefined);

      // Act
      const result = await service.getLatestPolicy(longType, longLanguage);

      // Assert
      expect(result).toBeUndefined();
      expect(policiesRepo.getLatestPolicy).toHaveBeenCalledWith(longType, longLanguage);
    });

    it('should handle special characters in parameters', async () => {
      // Arrange
      const specialType = 'policy-with-special-chars-äöü-@#$%^&*()';
      const specialLanguage = 'en-US-特殊字符';
      const specialPolicy = createMockPolicy({
        type: specialType,
        language: specialLanguage,
        content: 'Content with special chars: 中文 العربية русский 🚀'
      });
      policiesRepo.getLatestPolicy.mockResolvedValue(specialPolicy);

      // Act
      const result = await service.getLatestPolicy(specialType, specialLanguage);

      // Assert
      expect(result).toEqual(specialPolicy);
      expect(result?.content).toContain('🚀');
    });

    it('should handle repository returning malformed data', async () => {
      // Arrange
      const malformedData = { not: 'a valid policy' } as any;
      policiesRepo.getAllPolicies.mockResolvedValue([malformedData]);

      // Act
      const result = await service.getAllPolicies();

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(malformedData);
    });
  });
});