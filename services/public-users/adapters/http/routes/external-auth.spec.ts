import { describe, it, beforeEach, expect, vi, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import externalAuthRoutes from './external-auth';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { createMockUser } from '../../../tests/mocks/user-mock';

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
    user: createMockUser(),
    accessToken: 'jwt-token-123',
    refreshToken: 'refresh-token-456',
    redirectUrl: '/dashboard',
  };

  beforeEach(async () => {
    mockExternalAuthService = {
      processExternalSignup: vi.fn(),
    };

    fastify = buildFastifyWithMockDI({
      externalAuthService: mockExternalAuthService,
    });

    await fastify.register(externalAuthRoutes, { prefix: '/api' });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.clearAllMocks();
  });

  describe('POST /api/signup/external', () => {
    it('should successfully process external signup', async () => {
      mockExternalAuthService.processExternalSignup.mockResolvedValue(successResponse);

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: validPayload,
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual({
        accessToken: successResponse.accessToken,
        refreshToken: successResponse.refreshToken,
        redirectUrl: successResponse.redirectUrl,
      });
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(validPayload);
    });

    it('should return 400 for missing provider', async () => {
      const invalidPayload = { ...validPayload, provider: undefined };
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: invalidPayload,
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toBe('Validation error');
    });

    it('should return 400 for invalid provider', async () => {
      const invalidPayload = { ...validPayload, provider: 'invalid-provider' };
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: invalidPayload,
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toBe('Validation error');
    });

    it('should return 400 for missing providerToken', async () => {
      const invalidPayload = { ...validPayload, providerToken: undefined };
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: invalidPayload,
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toBe('Validation error');
    });

    it('should return 400 for invalid email format', async () => {
      const invalidPayload = {
        ...validPayload,
        providerUserData: {
          ...validPayload.providerUserData,
          email: 'invalid-email',
        },
      };
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: invalidPayload,
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).message).toBe('Validation error');
    });

    it('should handle service errors with 500', async () => {
      mockExternalAuthService.processExternalSignup.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: validPayload,
      });

      expect(response.statusCode).toBe(500);
    });

    it('should support apple provider', async () => {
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

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: applePayload,
      });

      expect(response.statusCode).toBe(200);
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(applePayload);
    });

    it('should support microsoft provider', async () => {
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

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/signup/external',
        payload: microsoftPayload,
      });

      expect(response.statusCode).toBe(200);
      expect(mockExternalAuthService.processExternalSignup).toHaveBeenCalledWith(microsoftPayload);
    });
  });
});
