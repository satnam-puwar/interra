import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import user2FaRoutes from './user-2fa.route';
import { buildFastifyTestServer } from '../tests/server-factory';
import type { IdentityServiceDIContainer } from '../../../di';
import type {
  IUser2FaService,
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';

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
    mockUser2FaService = {
      send2FaCode: vi.fn(),
      activate2Fa: vi.fn(),
      deactivate2Fa: vi.fn(),
    } as any;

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

    const di: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: {} as any,
      roleService: {} as any,
      moduleService: {} as any,
      entraUserService: {} as any,
      entraAuthRepo: {} as any,
      authorizationManagementService: {} as any,
      authorizationService: {} as any,
      staffService: {} as any,
      user2FaService: mockUser2FaService,
      termsAndConditionsService: {} as any,
      invitationService: {} as any,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      notificationService: {} as any,
      staffTenantRepo: {} as any,
      userMfaService: {} as any,
    };

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', { getter: () => di });
    fastify.register(user2FaRoutes, { prefix: '/user' });
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      request.principal = principal;
    });
    await fastify.ready();
  });

  describe('POST /user/send-code', () => {
    it('sends a 2FA activation code', async () => {
      mockUser2FaService.send2FaCode.mockResolvedValue('ok');
      const payload: User2FaRequest = {
        tenantId: fixedTenantId.attributes
          .value as `${string}-${string}-${string}-${string}-${string}`,
        userId: fixedUserId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
        expect.objectContaining(payload),
      );
    });
  });

  describe('POST /user/activate', () => {
    it('activates 2FA for user', async () => {
      mockUser2FaService.activate2Fa.mockResolvedValue({ recoveryCodes: ['abc', 'def'] });
      const payload: UserActivate2FaRequest = {
        tenantId: fixedTenantId.attributes
          .value as `${string}-${string}-${string}-${string}-${string}`,
        userId: fixedUserId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
      expect(JSON.parse(res.body)).toEqual({ recoveryCodes: ['abc', 'def'] });
      expect(mockUser2FaService.activate2Fa).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining(payload),
      );
    });
  });

  describe('DELETE /user/deactivate', () => {
    it('deactivates 2FA for user', async () => {
      mockUser2FaService.deactivate2Fa.mockResolvedValue('Deactivated');
      const payload: UserDeactivate2FaRequest = {
        tenantId: fixedTenantId.attributes
          .value as `${string}-${string}-${string}-${string}-${string}`,
        userId: fixedUserId.attributes.value as `${string}-${string}-${string}-${string}-${string}`,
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
        expect.objectContaining(payload),
      );
    });
  });
});
