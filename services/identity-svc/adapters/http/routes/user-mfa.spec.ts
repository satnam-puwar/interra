import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import userMfaRoutes from './user-mfa'; // adjust import path
import { buildFastifyTestServer } from '../tests/server-factory';
import type { IdentityServiceDIContainer } from '../../../di';
import type { IUserMfaService } from '@domain/interfaces/user-mfa-service';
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

describe('userMfa routes', () => {
  let fastify: FastifyInstance;
  let mockUserMfaService: MockedObject<IUserMfaService>;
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
  function buildMockMfa(overrides: Partial<any> = {}): any {
    return {
      id: { attributes: { value: new UUID().attributes.value } },
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: { attributes: { value: fixedUserId.attributes.value } },
      updatedBy: { attributes: { value: fixedUserId.attributes.value } },
      attributes: {
        userId: { attributes: { value: fixedUserId.attributes.value } },
        mfaType: 'email',
        mfaValue: 'user@example.com',
        isEnabled: true,
        ...overrides,
      },
    };
  }

  beforeEach(async () => {
    mockUserMfaService = {
      addMfa: vi.fn(),
      getMfaByUserId: vi.fn(),
    };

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
      userMfaService: mockUserMfaService,
      user2FaService: {} as any,
      termsAndConditionsService: {} as any,
      invitationService: {} as any,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      notificationService: {} as any,
      staffTenantRepo: {} as any,
    };

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', di);
    fastify.register(userMfaRoutes, { prefix: '/user' });
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      request.principal = principal;
    });
    await fastify.ready();
  });

  describe('POST /user/:userId/mfa', () => {
    it('creates a new MFA record', async () => {
      const mockMfa = buildMockMfa();
      mockUserMfaService.addMfa.mockResolvedValue(mockMfa);

      const res = await fastify.inject({
        method: 'POST',
        url: `/user/${fixedUserId.attributes.value}/mfa`,
        payload: {
          mfaType: 'email',
          mfaValue: 'user@example.com',
          isEnabled: true,
        },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('attributes');
      expect(mockUserMfaService.addMfa).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: fixedUserId.attributes.value,
          mfaType: 'email',
          mfaValue: 'user@example.com',
          isEnabled: true,
        }),
        expect.anything(),
      );
    });
  });

  describe('GET /user/:userId/mfa', () => {
    it('returns all MFA records for user', async () => {
      const mfa1 = buildMockMfa();
      const mfa2 = buildMockMfa({ mfaType: 'phone', mfaValue: '+1234567890', isEnabled: false });
      mockUserMfaService.getMfaByUserId.mockResolvedValue([mfa1, mfa2]);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user/${fixedUserId.attributes.value}/mfa`,
      });
      expect(res.statusCode).toBe(200);

      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);

      expect(body[0].attributes).toMatchObject({
        mfaType: 'email',
        mfaValue: 'user@example.com',
        isEnabled: true,
      });
      expect(body[1].attributes).toMatchObject({
        mfaType: 'phone',
        mfaValue: '+1234567890',
        isEnabled: false,
      });

      expect(mockUserMfaService.getMfaByUserId).toHaveBeenCalledWith(
        fixedUserId.attributes.value,
        expect.anything(),
      );
    });
  });
});
