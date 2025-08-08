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

    it('should return 404 when policy not found', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(null);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/nonexistent',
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

    it('should handle unexpected language format gracefully', async () => {
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies/privacy?lang=123',
      });

      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith('privacy', '123');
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
    });

    it('should return empty array when no policies exist', async () => {
      mockPoliciesService.getAllPolicies.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    });

    it('should handle service errors with 500', async () => {
      mockPoliciesService.getAllPolicies.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/policies',
      });

      expect(response.statusCode).toBe(500);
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
    });
  });

  describe('DI container edge case', () => {
    it('should throw if policiesService is missing from DI container', async () => {
      const brokenFastify = buildFastifyWithMockDI({});

      await brokenFastify.register(policiesRoutes, { prefix: '/policies' });
      await brokenFastify.ready();

      const response = await brokenFastify.inject({
        method: 'GET',
        url: '/policies/privacy',
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
