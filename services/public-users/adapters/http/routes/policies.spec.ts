import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import policiesRoutes from './policies';
import { buildFastifyWithMockDI } from '../tests/server-factory';

describe('Policies Routes', () => {
  let fastify: FastifyInstance;
  let mockPoliciesService: any;

  beforeEach(async () => {
    // Create mock service
    mockPoliciesService = {
      getLatestPolicy: vi.fn(),
      getAllPolicies: vi.fn(),
    };

    // Build Fastify with mocked DI
    fastify = buildFastifyWithMockDI({
      policiesService: mockPoliciesService,
    });

    // Register policies routes
    await fastify.register(policiesRoutes, { prefix: '/api' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('GET /api/policies/:type', () => {
    const validPolicy = {
      id: '1',
      type: 'privacy',
      language: 'en',
      content: 'Privacy policy content',
      version: '1.0.0',
      createdAt: new Date().toISOString(),
    };

    it('should return policy by type with default language', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual(validPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(
        'privacy',
        'en'
      );
    });

    it('should return policy by type with specified language', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy?lang=es',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual(validPolicy);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(
        'privacy',
        'es'
      );
    });

    it('should return 404 when policy not found', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(null);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/nonexistent',
      });

      // Assert
      expect(response.statusCode).toBe(404);
      expect(JSON.parse(response.body)).toEqual({
        message: 'Policy not found',
      });
    });

    it('should handle service errors with 500', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockRejectedValue(
        new Error('Database error')
      );

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy',
      });

      // Assert
      expect(response.statusCode).toBe(500);
    });

    it('should validate policy type parameter', async () => {
      // Act - empty type should fail validation
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/',
      });

      // Assert
      expect(response.statusCode).toBe(404); // Fastify route not found
    });

    it('should handle null language parameter and use default', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      // Act - pass 'null' as string
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy?lang=null',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(
        'privacy',
        'en'
      );
    });

    it('should handle undefined language parameter and use default', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      // Act - no lang parameter
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(
        'privacy',
        'en'
      );
    });

    it('should handle empty string language parameter and use default', async () => {
      // Arrange
      mockPoliciesService.getLatestPolicy.mockResolvedValue(validPolicy);

      // Act - empty string lang parameter
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies/privacy?lang=',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockPoliciesService.getLatestPolicy).toHaveBeenCalledWith(
        'privacy',
        'en'
      );
    });
  });

  describe('GET /api/policies', () => {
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
      // Arrange
      mockPoliciesService.getAllPolicies.mockResolvedValue(mockPolicies);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual(mockPolicies);
      expect(mockPoliciesService.getAllPolicies).toHaveBeenCalled();
    });

    it('should return empty array when no policies exist', async () => {
      // Arrange
      mockPoliciesService.getAllPolicies.mockResolvedValue([]);

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies',
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual([]);
    });

    it('should handle service errors with 500', async () => {
      // Arrange
      mockPoliciesService.getAllPolicies.mockRejectedValue(
        new Error('Database error')
      );

      // Act
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/policies',
      });

      // Assert
      expect(response.statusCode).toBe(500);
    });
  });
});