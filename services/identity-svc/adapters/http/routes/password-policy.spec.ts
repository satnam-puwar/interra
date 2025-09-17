import type { IPasswordPolicyService, ITenantService, IUserService } from '@domain/interfaces';
import type { AppTokenPayload } from '@intterra/http';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IdentityServiceDIContainer } from '../../../di';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import passwordPolicyRoutes from './password-policy';

// Minimal shape to satisfy transformPasswordPolicyToDTO expectations
function makePolicy(overrides: Partial<any> = {}): any {
  const now = new Date('2024-01-01T00:00:00.000Z');
  return {
    id: new UUID(),
    createdAt: now,
    updatedAt: now,
    createdBy: new UUID(),
    updatedBy: new UUID(),
    attributes: {
      tenantId: new UUID(),
      minLength: 12,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      enforceHistory: true,
      historyCount: 5,
      enableMaxAge: true,
      maxAgeDays: 90,
      enableMinAge: false,
      minAgeDays: null,
      requireChangeOnFirstLogin: false,
      ...overrides,
    },
  };
}

describe('password policy routes', () => {
  let fastify: FastifyInstance;
  let mockPasswordService: MockedObject<IPasswordPolicyService>;

  const userId = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const userPayload: AppTokenPayload = {
    sessionId: 'test-session',
    userId,
    tenantId,
    externalAuthUserId: 'ext',
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  beforeEach(async () => {
    fastify = buildFastifyTestServer();

    const di: IdentityServiceDIContainer = {
      // only provide what password-policy routes use
      userService: {} as unknown as IUserService,
      tenantService: {} as unknown as ITenantService,
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      entraUserService: {} as any,
      entraAuthRepo: {} as any,
      groupService: {} as any,
      roleService: {} as any,
      moduleService: {} as any,
      staffService: {} as any,
      authorizationService: {
        can: vi.fn().mockResolvedValue(true),
        enforceOrThrow: vi.fn(),
      } as any,
      authorizationManagementService: {} as any,
      passwordPolicy: vi.fn() as unknown as any,
    } as IdentityServiceDIContainer;

    mockPasswordService = {
      createPasswordPolicy: vi.fn(),
      getPasswordPoliciesByTenantId: vi.fn(),
    } as unknown as MockedObject<IPasswordPolicyService>;
    di.passwordPolicy = mockPasswordService as any;

    fastify.decorate('diContainer', di);

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = userPayload;
    });

    // register authz plugin so route config.auth works and principal is set
    fastify.register(fastifyAuthz, {
      authorizationService: di.authorizationService as any,
    });

    fastify.register(passwordPolicyRoutes);
    await fastify.ready();
  });

  describe('POST /', () => {
    const validBody = {
      minLength: 10,
      maxLength: 64,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      enforceHistory: true,
      historyCount: 3,
      enableMaxAge: true,
      maxAgeDays: 120,
      enableMinAge: false,
      // omit or set to valid value when disabled
      minAgeDays: 1,
      requireChangeOnFirstLogin: false,
    };

    it('returns 201 and policy DTO on success', async () => {
      const policy = makePolicy(validBody);
      mockPasswordService.createPasswordPolicy.mockResolvedValue(policy as any);

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: validBody,
        headers: { 'content-type': 'application/json' },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('attributes');
      expect(mockPasswordService.createPasswordPolicy).toHaveBeenCalledWith(
        validBody,
        userId,
        tenantId,
      );
    });

    it('returns 400 when validation fails', async () => {
      const invalid = { ...validBody, minLength: 4 }; // below minimum 8
      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalid,
        headers: { 'content-type': 'application/json' },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /', () => {
    it('returns 200 and policy DTO when found', async () => {
      const policy = makePolicy();
      mockPasswordService.getPasswordPoliciesByTenantId.mockResolvedValue(policy as any);

      const res = await fastify.inject({ method: 'GET', url: '/' });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('attributes');
      expect(mockPasswordService.getPasswordPoliciesByTenantId).toHaveBeenCalledWith(
        tenantId,
        userId,
      );
    });

    it('returns 404 when not found', async () => {
      mockPasswordService.getPasswordPoliciesByTenantId.mockResolvedValue(null as any);
      const res = await fastify.inject({ method: 'GET', url: '/' });
      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('error');
    });
  });
});
