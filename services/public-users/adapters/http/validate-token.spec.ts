import { describe, it, expect, vi } from 'vitest';
import { validateToken } from './validate-token';
import { UnauthorizedError, CacheError } from '@intterra/errors';
import type { FastifyRequest } from 'fastify';
import type { AppTokenPayloadDTO } from '@intterra/http';

// Helper to create a mock FastifyRequest with DI container
function createMockRequest(isTokenActive = true, throwCacheError = false): FastifyRequest {
  return {
    diContainer: {
      userService: {
        isTokenStillActive: vi.fn(async (_token: string): Promise<boolean> => {
          if (throwCacheError) throw new CacheError('Redis down');
          return Promise.resolve(isTokenActive);
        }),
      },
    },
  } as unknown as FastifyRequest;
}

describe('validateToken', () => {
  const validToken = 'sometoken';
  const validPayload: AppTokenPayloadDTO = {
    userId: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: 'tenant-1',
  } as any;

  it('returns true for valid token and payload', async () => {
    const req = createMockRequest(true);
    await expect(validateToken(req, validToken, validPayload)).resolves.toBe(true);
  });

  it('throws UnauthorizedError for missing token', async () => {
    const req = createMockRequest();
    await expect(validateToken(req, '', validPayload)).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError for blank token', async () => {
    const req = createMockRequest();
    await expect(validateToken(req, '   ', validPayload)).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError if token is not active', async () => {
    const req = createMockRequest(false);
    await expect(validateToken(req, validToken, validPayload)).rejects.toThrow(UnauthorizedError);
  });

  it('allows if CacheError is thrown (Redis down)', async () => {
    const req = createMockRequest(true, true);
    await expect(validateToken(req, validToken, validPayload)).resolves.toBe(true);
  });

  it('throws UnauthorizedError if userId is missing', async () => {
    const req = createMockRequest();
    const payload = { ...validPayload, userId: undefined };
    await expect(validateToken(req, validToken, payload as any)).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError if tenantId is missing', async () => {
    const req = createMockRequest();
    const payload = { ...validPayload, tenantId: undefined };
    await expect(validateToken(req, validToken, payload as any)).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError if userId is not a valid UUID', async () => {
    const req = createMockRequest();
    const payload = { ...validPayload, userId: 'not-a-uuid' };
    await expect(validateToken(req, validToken, payload as any)).rejects.toThrow(UnauthorizedError);
  });

  it('re-throws UnauthorizedError from userService', async () => {
    const req = {
      diContainer: {
        userService: {
          isTokenStillActive: vi.fn(() => {
            throw new UnauthorizedError('custom');
          }),
        },
      },
    } as unknown as FastifyRequest;
    await expect(validateToken(req, validToken, validPayload)).rejects.toThrow(UnauthorizedError);
  });
});
