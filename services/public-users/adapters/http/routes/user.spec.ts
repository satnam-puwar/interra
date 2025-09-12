import type Fastify from 'fastify';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import userProfileManagementRoutes from './user';
import { UUID } from '@intterra/shared-domain/value-objects';
import { buildFastifyWithMockDI } from '../tests/server-factory';
import type { AppTokenPayload } from '@intterra/http';
import type { Principal } from '@intterra/authz';

describe('userProfileManagementRoutes', () => {
  let fastify: ReturnType<typeof Fastify>;
  const fixedUserId = new UUID('3fa85f64-5717-4562-b3fc-2c963f66afa6');
  const fixedTenantId = new UUID('3fa85f64-5717-4562-b3fc-2c963f66afa6');

  const mockUserPayload: AppTokenPayload = {
    sessionId: new UUID().attributes.value,
    userId: fixedUserId,
    tenantId: fixedTenantId,
    externalAuthUserId: new UUID().attributes.value,
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
    email: 'test@example.com',
  };

  const principal: Principal = {
    authenticated: true,
    userId: fixedUserId,
    tenantId: fixedTenantId,
  };

  const mockUser = {
    id: { attributes: { value: fixedUserId.attributes.value } },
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
    userId: fixedUserId.attributes.value,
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

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request: any, _: any) => {
      await Promise.resolve(); // Keep async for hook compatibility
      request.userPayload = mockUserPayload;
      request.principal = principal;
    });

    fastify.register(userProfileManagementRoutes, { prefix: '/user' });
    await fastify.ready();
  });

  it('GET /user/profile returns 200 when authenticated', async () => {
    const res = await fastify.inject({
      method: 'GET',
      url: '/user/profile',
    });
    if (res.statusCode !== 200) console.error('GET /user/profile payload:', res.payload);
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.attributes.email).toBe('test@example.com');
  });

  it('PUT /user/profile returns 200 when authenticated', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile',
      payload: { firstName: 'A' },
    });
    if (res.statusCode !== 200) console.error('PUT /user/profile payload:', res.payload);
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.attributes.email).toBe('test@example.com');
  });

  it('PUT /user/profile/email returns 202 when authenticated', async () => {
    const res = await fastify.inject({
      method: 'PUT',
      url: '/user/profile/email',
      payload: { email: 'new@example.com' },
    });
    if (res.statusCode !== 202) console.error('PUT /user/profile/email payload:', res.payload);
    expect(res.statusCode).toBe(202);
  });

  it('POST /user/profile/email/verify returns 200 when authenticated', async () => {
    const res = await fastify.inject({
      method: 'POST',
      url: '/user/profile/email/verify',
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
    });
    expect(res.statusCode).toBe(204);
    expect(res.payload).toBe('');
  });
});
