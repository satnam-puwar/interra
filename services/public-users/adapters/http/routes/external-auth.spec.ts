import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import externalAuthRoutes from './external-auth';
import { buildFastifyWithMockDI } from '../tests/server-factory';



describe('External Auth Routes', () => {
  let fastify: FastifyInstance;
  let mockExternalAuthService: any;

  const validPayload = {
    provider: 'google',
    providerToken: 'test-token-123',
    providerUserData: {
      email: 'test@example.com',
      name: 'Test User',
      providerId: 'google-uid-123',
    },
  };

  const successResponse = {
    accessToken: 'jwt-token-123',
    redirectUrl: '/dashboard',
  };

  beforeEach(async () => {
    // Create mock service
    mockExternalAuthService = {
      processExternalSignup: vi.fn(),
    };

    // Build Fastify with mocked DI
    fastify = buildFastifyWithMockDI({
      externalAuthService: mockExternalAuthService,
    });

    // Register external auth routes
    await fastify.register(externalAuthRoutes, { prefix: '/api' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('POST /api/signup/external', () => {
    it('should successfully process external signup', async () => {
      // Arrange
      mockExternalAuthService.processExternalSignup.mockResolvedValue(successResponse);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual(successResponse);
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(validPayload);
    });

    it('should validate request payload - missing provider', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: {
          ...validPayload,
          provider: undefined,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should validate request payload - invalid provider', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: {
          ...validPayload,
          provider: 'invalid-provider',
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should validate request payload - missing providerToken', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: {
          ...validPayload,
          providerToken: undefined,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should validate request payload - invalid email format', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: {
          ...validPayload,
          providerUserData: {
            ...validPayload.providerUserData,
            email: 'invalid-email',
          },
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle service errors with 500', async () => {
      // Arrange
      mockExternalAuthService.processExternalSignup.mockRejectedValue(
        new Error('Database error')
      );

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: validPayload,
      });

      // Assert
      expect(response.statusCode).toBe(500);
    });

    it('should support apple provider', async () => {
      // Arrange
      const applePayload = {
        provider: 'apple',
        providerToken: 'apple-token-123',
        providerUserData: {
          email: 'apple@example.com',
          name: 'Apple User',
          providerId: 'apple-uid-123',
        },
      };
      mockExternalAuthService.processExternalSignup.mockResolvedValue(successResponse);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: applePayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(applePayload);
    });

    it('should support microsoft provider', async () => {
      // Arrange
      const microsoftPayload = {
        provider: 'microsoft',
        providerToken: 'microsoft-token-123',
        providerUserData: {
          email: 'microsoft@example.com',
          name: 'Microsoft User',
          providerId: 'microsoft-uid-123',
        },
      };
      mockExternalAuthService.processExternalSignup.mockResolvedValue(successResponse);

      // Act
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: microsoftPayload,
      });

      // Assert
      expect(response.statusCode).toBe(200);
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(microsoftPayload);
    });
  });
});
