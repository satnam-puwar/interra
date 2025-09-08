import type Fastify from 'fastify';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import userProfileManagementRoutes from './user';
import { UUID } from '@intterra/shared-domain/value-objects';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import { UnauthorizedError } from '@intterra/errors';

// Mock the getAuthenticatedUser function
vi.mock('@intterra/http/middleware/authn/fastify-authn', () => ({
  getAuthenticatedUser: vi.fn().mockImplementation((request: any) => {
    // Simulate authentication middleware behavior
    const authHeader = request.headers?.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('User not authenticated');
    }

    return {
      userId: new UUID('3fa85f64-5717-4562-b3fc-2c963f66afa6'),
      tenantId: new UUID('3fa85f64-5717-4562-b3fc-2c963f66afa6'),
      sessionId: 'session-123',
      email: 'test@example.com',
      roles: [],
    };
  }),
}));

describe('userProfileManagementRoutes', () => {
  let fastify: ReturnType<typeof Fastify>;
  const mockUser = {
    id: { attributes: { value: '3fa85f64-5717-4562-b3fc-2c963f66afa6' } },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    fullName: 'Test User',
    isActive: true,
    lastLoginAt: null,
  } as any;

  const mockVerifyPayload = {
    userId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    email: 'test@example.com',
  };

  beforeEach(async () => {
    const mockUserService = {
      verifyAccessToken: vi.fn().mockResolvedValue(mockVerifyPayload),
      getById: vi.fn().mockResolvedValue(mockUser),
      updateUserProfile: vi.fn().mockResolvedValue(mockUser),
      initiateEmailChange: vi.fn().mockResolvedValue(undefined),
      confirmEmailChange: vi.fn().mockResolvedValue(undefined),
      confirmEmailChangeWithToken: vi.fn().mockResolvedValue(mockUser),
      deleteUserAccount: vi.fn().mockResolvedValue(undefined),
    } as any;

    // Use the server factory that includes error handler
    fastify = buildFastifyWithMockDI({ userService: mockUserService });

    fastify.register(userProfileManagementRoutes, { prefix: '/user' });
    await fastify.ready();
  });

  it('GET /user/profile returns 401 when missing token', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/user/profile' });
    expect(res.statusCode).toBe(401);
  });

  it('GET /user/profile returns 200 when token provided', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/user/profile',
      headers: { Authorization: 'Bearer token' },
    });
    if (res.statusCode !== 200) console.error('GET /user/profile payload:', res.payload);
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.attributes.email).toBe('test@example.com');
  });

  it('PUT /user/profile returns 401 when missing token', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile',
      payload: { firstName: 'A' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('PUT /user/profile returns 200 when token provided', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile',
      headers: { Authorization: 'Bearer token' },
      payload: { firstName: 'A' },
    });
    if (res.statusCode !== 200) console.error('PUT /user/profile payload:', res.payload);
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.attributes.email).toBe('test@example.com');
  });

  it('PUT /user/profile/email returns 401 when missing token', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile/email',
      payload: { email: 'a@b.com' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('PUT /user/profile/email returns 202 when token provided', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile/email',
      headers: { Authorization: 'Bearer token' },
      payload: { email: 'new@example.com' },
    });
    if (res.statusCode !== 202) console.error('PUT /user/profile/email payload:', res.payload);
    expect(res.statusCode).toBe(202);
  });

  it('POST /user/profile/email/verify returns 401 when missing token', async () => {
    const res = await fastify.inject({
      method: 'POST',
      url: '/user/profile/email/verify',
      payload: { email: 'new@example.com', otp: '123456' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST /user/profile/email/verify returns 200 when token provided', async () => {
    const res = await fastify.inject({
      method: 'POST',
      url: '/user/profile/email/verify',
      headers: { Authorization: 'Bearer token' },
      payload: { email: 'new@example.com', otp: '123456' },
    });
    if (res.statusCode !== 200)
      console.error('POST /user/profile/email/verify payload:', res.payload);
    expect(res.statusCode).toBe(200);
  });

  it('GET /user/profile/email/verify returns 400 when token missing', async () => {
    const res = await fastify.inject({ method: 'GET', url: '/user/profile/email/verify' });
    expect(res.statusCode).toBe(400);
  });

  it('GET /user/profile/email/verify returns 200 when token provided', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/user/profile/email/verify?token=abc',
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.attributes.email).toBe('test@example.com');
  });

  it('DELETE /user/profile succeeds (204)', async () => {
    const res = await fastify.inject({
      method: 'DELETE',
      url: '/user/profile',
      headers: { Authorization: 'Bearer token' },
    });
    expect(res.statusCode).toBe(204);
    expect(res.payload).toBe('');
  });
});
