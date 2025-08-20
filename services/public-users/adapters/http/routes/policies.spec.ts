import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import policiesRoutes from './policies';
import { buildFastifyWithMockDI } from '../tests/server-factory';

describe('Policies Routes', () => {
  let fastify: FastifyInstance;
  let mockPoliciesService: any;

  const validPolicy = {
    id: '1',
    type: 'privacy',
    language: 'en',
    content: 'Privacy policy content',
    version: '1.0.0',
    createdAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    mockPoliciesService = {
      getLatestPolicy: vi.fn(),
      getAllPolicies: vi.fn(),
    };

    fastify = buildFastifyWithMockDI({
      policiesService: mockPoliciesService,
    });

    await fastify.register(policiesRoutes, { prefix: '/policies' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('GET /policies/:type', () => {
    it('should return policy by type with default language', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(validPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should return policy by type with specified language', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=es',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(validPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'es');
    });

    it('should handle different policy types', async () => {
      const termsPolicy = { ...validPolicy, type: 'terms', content: 'Terms content' };
      mockPoliciesService.getLatestPolicy.mockResolvedValue(termsPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/terms',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(termsPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('terms', 'en');
    });

    it('should handle cookies policy type', async () => {
      const cookiesPolicy = { ...validPolicy, type: 'cookies', content: 'Cookies policy content' };
      mockPoliciesService.getLatestPolicy.mockResolvedValue(cookiesPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/cookies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(cookiesPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('cookies', 'en');
    });

    it('should handle special characters in policy type', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy-policy',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy-policy', 'en');
    });

    it('should handle different language codes', async () => {
      const languageCodes = ['fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko'];

      for (const lang of languageCodes) {
        mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

        const response = await fastify.inject({
          method: 'GET',
          url: `/policies/privacy?lang=${lang}`,
        });

        expect(response.statusCode).toBe(200);
        expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', lang);

        vi.clearAllMocks();
      }
    });

    it('should handle language codes with country variants', async () => {
      const countryVariants = ['en-US', 'en-GB', 'fr-CA', 'es-MX'];

      for (const lang of countryVariants) {
        mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

        const response = await fastify.inject({
          method: 'GET',
          url: `/policies/privacy?lang=${lang}`,
        });

        expect(response.statusCode).toBe(200);
        expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', lang);

        vi.clearAllMocks();
      }
    });

    it('should return 404 when policy not found', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(null);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/nonexistent',
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ message: 'Policy not found' });
    });

    it('should return 404 when policy not found for specific language', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(undefined);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=xyz',
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ message: 'Policy not found' });
    });

    it('should handle service errors with 500', async () => {
      mockPoliciesService.getLatestPolicy.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy',
      });

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({ message: 'Internal server error' });
    });

    it('should handle different types of service errors', async () => {
      const errors = [
        new Error('Connection timeout'),
        new Error('Network unavailable'),
        new Error('Permission denied'),
        new TypeError('Invalid type'),
      ];

      for (const error of errors) {
        mockPoliciesService.getLatestPolicy.mockRejectedValue(error);

        const response = await fastify.inject({
          method: 'GET',
          url: '/policies/privacy',
        });

        expect(response.statusCode).toBe(500);
        expect(response.json()).toEqual({ message: 'Internal server error' });

        vi.clearAllMocks();
      }
    });

    it('should return 404 for unknown policy type', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(null);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/unknown-type',
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ message: 'Policy not found' });
    });

    it('should handle null language parameter and use default', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=null',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should handle undefined language parameter and use default', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should handle empty string language parameter and use default', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should handle whitespace language parameter and use as-is', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=%20',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', ' ');
    });

    it('should handle unexpected language format by falling back to default', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=123',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'en');
    });

    it('should handle very long policy type names', async () => {
      const longType = 'a'.repeat(100);
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: `/policies/${longType}`,
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(longType, 'en');
    });

    it('should handle URL encoded policy types', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy%20policy',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy policy', 'en');
    });

    it('should handle multiple query parameters', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=es&format=json&version=1',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', 'es');
    });

    it('should handle case sensitive policy types', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/PRIVACY',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('PRIVACY', 'en');
    });

    it('should handle numeric policy types', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/123',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('123', 'en');
    });
  });

  describe('GET /policies', () => {
    const mockPolicies = [
      {
        id: '1',
        type: 'privacy',
        language: 'en',
        content: 'Privacy policy',
      },
      {
        id: '2',
        type: 'terms',
        language: 'en',
        content: 'Terms and conditions',
      },
    ];

    it('should return all policies', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue(mockPolicies);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(mockPolicies);
      expect(mockPoliciesService.getAllPolicies).toHaveBeenCalled();
      expect(mockPoliciesService.getAllPolicies).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no policies exist', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
      expect(Array.isArray(response.json())).toBe(true);
    });

    it('should handle service errors with 500', async () => {
      mockPoliciesService.getAllPolicies.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({ message: 'Internal server error' });
    });

    it('should handle different types of service errors', async () => {
      const errors = [
        new Error('Connection timeout'),
        new TypeError('Type error'),
        new RangeError('Range error'),
        { name: 'CustomError', message: 'Custom error message' },
      ];

      for (const error of errors) {
        mockPoliciesService.getAllPolicies.mockRejectedValue(error);

        const response = await fastify.inject({
          method: 'GET',
          url: '/policies',
        });

        expect(response.statusCode).toBe(500);
        expect(response.json()).toEqual({ message: 'Internal server error' });

        vi.clearAllMocks();
      }
    });

    it('should handle large list of policies', async () => {
      const largeList = Array.from({ length: 100 }, (_, i) => ({
        id: String(i),
        type: 'privacy',
        language: 'en',
        content: `Policy ${i}`,
      }));

      mockPoliciesService.getAllPolicies.mockResolvedValue(largeList);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toHaveLength(100);
      expect(response.json()[0].content).toBe('Policy 0');
      expect(response.json()[99].content).toBe('Policy 99');
    });

    it('should handle mixed policy types and languages', async () => {
      const mixedPolicies = [
        { id: '1', type: 'privacy', language: 'en', content: 'Privacy EN' },
        { id: '2', type: 'privacy', language: 'es', content: 'Privacy ES' },
        { id: '3', type: 'terms', language: 'en', content: 'Terms EN' },
        { id: '4', type: 'terms', language: 'fr', content: 'Terms FR' },
        { id: '5', type: 'cookies', language: 'en', content: 'Cookies EN' },
      ];

      mockPoliciesService.getAllPolicies.mockResolvedValue(mixedPolicies);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toHaveLength(5);
      expect(response.json()).toEqual(mixedPolicies);
    });

    it('should handle policies with complex content', async () => {
      const complexPolicies = [
        {
          id: '1',
          type: 'privacy',
          language: 'en',
          content: 'Policy with special characters: äöü@#$%^&*()[]{}',
          metadata: { version: '1.2.3', lastModified: new Date().toISOString() },
        },
        {
          id: '2',
          type: 'terms',
          language: 'zh',
          content: '包含中文字符的政策内容',
          metadata: { version: '2.0.0', lastModified: new Date().toISOString() },
        },
      ];

      mockPoliciesService.getAllPolicies.mockResolvedValue(complexPolicies);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(complexPolicies);
      expect(response.json()[0].content).toContain('äöü@#$%^&*()[]{}');
      expect(response.json()[1].content).toContain('中文字符');
    });

    it('should handle null response from service', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue(null);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toBe(null);
    });

    it('should handle undefined response from service', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue(undefined);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.payload).toBe(''); // undefined serializes to empty string
    });

    it('should ignore query parameters for getAllPolicies endpoint', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue(mockPolicies);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies?lang=es&type=privacy&format=json',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(mockPolicies);
      expect(mockPoliciesService.getAllPolicies).toHaveBeenCalledWith(); // No parameters
    });

    it('should handle concurrent requests', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue(mockPolicies);

      const promises = Array.from({ length: 10 }, async () =>
        fastify.inject({
          method: 'GET',
          url: '/policies',
        }),
      );

      const responses = await Promise.all(promises);

      responses.forEach(response => {
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual(mockPolicies);
      });

      expect(mockPoliciesService.getAllPolicies).toHaveBeenCalledTimes(10);
    });

    it('should handle service timeout gracefully', async () => {
      const timeoutError = new Error('Request timeout');
      timeoutError.name = 'TimeoutError';
      mockPoliciesService.getAllPolicies.mockRejectedValue(timeoutError);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({ message: 'Internal server error' });
    });
  });

  describe('DI container edge case', () => {
    it('should throw if policiesService is missing from DI container', async () => {
      const brokenFastify = buildFastifyWithMockDI({});
      try {
        await brokenFastify.register(policiesRoutes, { prefix: '/policies' });
        await brokenFastify.ready();

        const response = await brokenFastify.inject({
          method: 'GET',
          url: '/policies/privacy',
        });

        expect(response.statusCode).toBe(500);
      } finally {
        await brokenFastify.close();
      }
    });
  });
});
