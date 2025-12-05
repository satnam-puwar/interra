import type { IUser2FaService } from '@domain/interfaces/user-2fa-service';
import type { Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import { createMockDiContainer, createMockUser2FaService } from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import user2FaRoutes from './user-2fa.route';

// Mock getAuthenticatedUser
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('user2Fa routes', () => {
  let fastify: FastifyInstance;
  let mockUser2FaService: MockedObject<IUser2FaService>;
  let mockGetAuthenticatedUser: any;
  let userPayload: AppTokenPayload;

  const fixedUserId = new UUID();
  const fixedTenantId = new UUID();
  const mockUserPayload: AppTokenPayload = {
    sessionId: new UUID().attributes.value,
    userId: fixedUserId,
    tenantId: fixedTenantId,
    externalAuthUserId: new UUID().attributes.value,
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  const principal: Principal = {
    authenticated: true,
    userId: fixedUserId,
    tenantId: fixedTenantId,
  };

  beforeEach(async () => {
    mockUser2FaService = createMockUser2FaService();

    userPayload = {
      sessionId: 'session-123',
      userId: fixedUserId,
      externalAuthUserId: 'external-auth-123',
      iat: Math.floor(Date.now() / 1000),
      tenantId: new UUID(),
      roles: [],
    };

    const { getAuthenticatedUser } = await import('@intterra/http');
    mockGetAuthenticatedUser = getAuthenticatedUser as any;
    mockGetAuthenticatedUser.mockReturnValue(userPayload);

    const diContainer = createMockDiContainer({ user2FaService: mockUser2FaService });

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', { getter: () => diContainer });
    fastify.register(user2FaRoutes, { prefix: '/user' });
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      request.principal = principal;
      request.resolvedTenantId = fixedTenantId;
    });
    await fastify.ready();
  });

  describe('POST /user/send-code', () => {
    it('sends a 2FA activation code for email method', async () => {
      mockUser2FaService.send2FaCode.mockResolvedValue({
        message: '2FA code sent successfully. Please check your email.',
      });
      const payload = {
        userId: fixedUserId.attributes.value,
        method: 'email',
        email: 'user@example.com',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/user/send-code',
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({
        message: '2FA code sent successfully. Please check your email.',
      });
      expect(mockUser2FaService.send2FaCode).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          tenantId: expect.any(UUID),
          userId: expect.any(UUID),
          method: 'email',
          email: 'user@example.com',
        }),
      );
    });

    it('sends a 2FA activation code for authenticator method', async () => {
      mockUser2FaService.send2FaCode.mockResolvedValue({
        message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
        secret: 'test-secret',
        secretBase32Encoded: 'test-secret-base32',
      });
      const payload = {
        userId: fixedUserId.attributes.value,
        method: 'authenticator',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/user/send-code',
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({
        message: 'TOTP secret generated. Use the secret to set up your authenticator app.',
        secret: 'test-secret',
        secretBase32Encoded: 'test-secret-base32',
      });
      expect(mockUser2FaService.send2FaCode).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          tenantId: expect.any(UUID),
          userId: expect.any(UUID),
          method: 'authenticator',
        }),
      );
    });
  });

  describe('POST /user/activate', () => {
    it('activates 2FA for user with email method', async () => {
      mockUser2FaService.activate2Fa.mockResolvedValue({
        recoveryCodes: ['recovery-code-1', 'recovery-code-2', 'recovery-code-3'],
      });
      const payload = {
        userId: fixedUserId.attributes.value,
        method: 'email',
        email: 'user@example.com',
        code: '123456',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/user/activate',
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({
        recoveryCodes: ['recovery-code-1', 'recovery-code-2', 'recovery-code-3'],
      });
      expect(mockUser2FaService.activate2Fa).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          tenantId: expect.any(UUID),
          userId: expect.any(UUID),
          method: 'email',
          email: 'user@example.com',
          code: '123456',
        }),
      );
    });

    it('activates 2FA for user with authenticator method', async () => {
      mockUser2FaService.activate2Fa.mockResolvedValue({
        recoveryCodes: ['recovery-code-1', 'recovery-code-2', 'recovery-code-3'],
      });
      const payload = {
        userId: fixedUserId.attributes.value,
        method: 'authenticator',
        code: '123456',
        secret: 'test-secret',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/user/activate',
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({
        recoveryCodes: ['recovery-code-1', 'recovery-code-2', 'recovery-code-3'],
      });
      expect(mockUser2FaService.activate2Fa).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          tenantId: expect.any(UUID),
          userId: expect.any(UUID),
          method: 'authenticator',
          code: '123456',
          secret: 'test-secret',
        }),
      );
    });
  });

  describe('POST /user/deactivate', () => {
    it('deactivates 2FA for user', async () => {
      mockUser2FaService.deactivate2Fa.mockResolvedValue('Deactivated');
      const payload = {
        userId: fixedUserId.attributes.value,
        method: 'email',
        code: '123456',
      };
      const res = await fastify.inject({
        method: 'POST',
        url: '/user/deactivate',
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ message: 'Deactivated' });
      expect(mockUser2FaService.deactivate2Fa).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          tenantId: expect.any(UUID),
          userId: expect.any(UUID),
          method: 'email',
          code: '123456',
        }),
      );
    });
  });
});
