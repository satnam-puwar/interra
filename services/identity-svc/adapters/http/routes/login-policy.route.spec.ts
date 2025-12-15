import type { MockedObject } from 'vitest';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply } from 'fastify';
import loginPolicyRoutes from './login-policy.route';
import type { IdentityServiceDIContainer } from '../../../di';
import { NotFoundError } from '@intterra/errors';
import { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
import { errorHandlerPlugin } from '@intterra/http';
import type { ILoginPolicyService } from '@src/domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';

describe('login-policy routes', () => {
  let fastify: FastifyInstance;
  let mockLoginPolicyService: MockedObject<ILoginPolicyService>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  const tenantId = new UUID('22222222-2222-4222-8222-222222222222');
  const actorId = new UUID('11111111-1111-4111-8111-111111111111');

  function buildServer({ skipPrincipal = false, skipTenant = false } = {}): FastifyInstance {
    const f: FastifyInstance = Fastify();
    f.setErrorHandler(errorHandlerPlugin);
    mockLoginPolicyService = {
      getLoginPolicy: vi.fn(),
      setLoginPolicy: vi.fn(),
      updateLoginPolicy: vi.fn(),
    };
    mockAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };
    const di: MockedObject<IdentityServiceDIContainer> = {
      loginPolicyService: mockLoginPolicyService,
      authorizationService: mockAuthorizationService,
      loginPolicyRepo: {} as any,
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: {} as any,
      entraAuthRepo: {} as any,
      entraUserService: {} as any,
      roleService: {} as any,
      authorizationManagementService: {} as any,
      moduleService: {} as any,
      userMfaService: {} as any,
      user2FaService: {} as any,
      staffService: {} as any,
      staffTenantRepo: {} as any,
      passwordPolicy: {} as any,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any,
      defaultPasswordPolicy: {} as any,
      eventLogPublisher: {} as any,
      passwordValidationService: {} as any,
      bulkUserService: {} as any,
      welcomeNotifier: {} as any,
    };
    f.decorate('diContainer', di);
    f.decorateRequest('diContainer', { getter: () => di });
    if (!skipPrincipal) {
      f.addHook('preHandler', (request: FastifyRequest, _reply: FastifyReply, done: () => void) => {
        (request as any).principal = {
          authenticated: true,
          userId: actorId,
          tenantId: tenantId,
        };
        if (!skipTenant) {
          (request as any).resolvedTenantId = tenantId;
        }
        done();
      });
    }
    f.register(loginPolicyRoutes, { prefix: '/tenants/:tenantId/login-policy' });
    return f;
  }

  beforeEach(async () => {
    fastify = buildServer();
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
  });

  const validBody = {
    maxFailedAttempts: 5,
    lockConfiguration: {
      duration: 30,
      durationUnit: 'MINUTES',
    },
  };
  // schema requires loginPolicyName, include it for valid requests
  const validBodyWithName = { ...validBody, loginPolicyName: 'default-policy-name' };

  function createMockPolicy(overrides: any = {}): TenantLoginPolicy {
    return TenantLoginPolicy.create(
      {
        tenantId,
        maxFailedAttempts: 5,
        lockConfiguration: {
          duration: 30,
          durationUnit: 'MINUTES',
        },
        loginPolicyName: 'default-policy-name',
        loginPolicyDescription: null,
        ...overrides,
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: actorId,
        updatedBy: actorId,
      },
    );
  }

  it('returns 404 if getLoginPolicy throws NotFoundError', async () => {
    mockLoginPolicyService.getLoginPolicy.mockRejectedValue(new NotFoundError('Login policy not found'));
    const res = await fastify.inject({
      method: 'GET',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      headers: { 'x-tenant-id': tenantId.attributes.value, Authorization: 'Bearer test-token' },
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns 200 if getLoginPolicy returns policy', async () => {
    const mockPolicy = createMockPolicy();
    mockLoginPolicyService.getLoginPolicy.mockResolvedValue(mockPolicy);
    const res = await fastify.inject({
      method: 'GET',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      headers: {
        'x-tenant-id': tenantId.attributes.value,
        Authorization: 'Bearer test-token',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.id).toBe(mockPolicy.id.attributes.value);
    expect(body.createdAt).toBe(mockPolicy.createdAt.toISOString());
    expect(body.updatedAt).toBe(mockPolicy.updatedAt.toISOString());
    expect(body.attributes.tenantId).toBe(tenantId.attributes.value);
    expect(body.attributes.maxFailedAttempts).toBe(5);
    expect(body.attributes.lockConfiguration.duration).toBe(30);
    expect(body.attributes.lockConfiguration.durationUnit).toBe('MINUTES');
  });

  it('returns 200 if setLoginPolicy returns policy', async () => {
    const mockPolicy = createMockPolicy();
    mockLoginPolicyService.setLoginPolicy.mockResolvedValue(mockPolicy);
    const res = await fastify.inject({
      method: 'PUT',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      payload: validBodyWithName,
      headers: {
        'content-type': 'application/json',
        'x-tenant-id': tenantId.attributes.value,
        Authorization: 'Bearer test-token',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.id).toBe(mockPolicy.id.attributes.value);
    expect(body.createdAt).toBe(mockPolicy.createdAt.toISOString());
    expect(body.updatedAt).toBe(mockPolicy.updatedAt.toISOString());
    expect(body.attributes.tenantId).toBe(tenantId.attributes.value);
    expect(body.attributes.maxFailedAttempts).toBe(5);
    expect(body.attributes.lockConfiguration.duration).toBe(30);
    expect(body.attributes.lockConfiguration.durationUnit).toBe('MINUTES');
  });

  it('returns 400 if setLoginPolicy called with missing lockDuration', async () => {
    const invalidBody = {
      maxFailedAttempts: 5,
      loginPolicyName: 'default-policy-name',
    };
    const res = await fastify.inject({
      method: 'PUT',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      payload: invalidBody,
      headers: {
        'content-type': 'application/json',
        'x-tenant-id': tenantId.attributes.value,
        Authorization: 'Bearer test-token',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('returns 401 when principal is missing for setLoginPolicy', async () => {
    const local = buildServer({ skipPrincipal: true });
    await local.ready();
    try {
      const res = await local.inject({
        method: 'PUT',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: validBodyWithName,
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer test-token',
        },
      });
      // tenantResolutionMiddleware throws UnauthorizedError when principal is missing
      expect(res.statusCode).toBe(401);
    } finally {
      await local.close();
    }
  });

  it('returns 400 if setLoginPolicy called with lockDuration less than minimum', async () => {
    const invalidDuration = {
      maxFailedAttempts: 5,
      lockConfiguration: {
        duration: 0,
        durationUnit: 'MINUTES',
      },
      loginPolicyName: 'default-policy-name',
    };
    const res = await fastify.inject({
      method: 'PUT',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      payload: invalidDuration,
      headers: {
        'content-type': 'application/json',
        'x-tenant-id': tenantId.attributes.value,
        Authorization: 'Bearer test-token',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('returns 500 if setLoginPolicy throws an error', async () => {
    mockLoginPolicyService.setLoginPolicy.mockRejectedValue(new Error('Something went wrong'));
    const res = await fastify.inject({
      method: 'PUT',
      url: `/tenants/${tenantId.attributes.value}/login-policy/`,
      payload: validBodyWithName,
      headers: {
        'content-type': 'application/json',
        'x-tenant-id': tenantId.attributes.value,
        Authorization: 'Bearer test-token',
      },
    });
    expect(res.statusCode).toBe(500);
  });

  describe('PATCH /tenants/:tenantId/login-policy - Update login policy', () => {
    const updateBody = {
      maxFailedAttempts: 10,
      lockConfiguration: {
        duration: 60,
        durationUnit: 'HOURS',
      },
      loginPolicyName: 'updated-policy-name',
      loginPolicyDescription: 'Updated description',
    };

    it('returns 200 if updateLoginPolicy returns policy', async () => {
      const mockPolicy = createMockPolicy({
        maxFailedAttempts: 10,
        lockConfiguration: {
          duration: 60,
          durationUnit: 'HOURS',
        },
        loginPolicyName: 'updated-policy-name',
        loginPolicyDescription: 'Updated description',
      });
      mockLoginPolicyService.updateLoginPolicy.mockResolvedValue(mockPolicy);
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: updateBody,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.id).toBe(mockPolicy.id.attributes.value);
      expect(body.attributes.maxFailedAttempts).toBe(10);
      expect(body.attributes.lockConfiguration.duration).toBe(60);
      expect(body.attributes.lockConfiguration.durationUnit).toBe('HOURS');
      expect(body.attributes.loginPolicyName).toBe('updated-policy-name');
      expect(body.attributes.loginPolicyDescription).toBe('Updated description');
      expect(mockLoginPolicyService.updateLoginPolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: actorId,
          tenantId: tenantId,
        }),
        expect.objectContaining({
          tenantId: tenantId,
          maxFailedAttempts: 10,
          lockConfiguration: {
            duration: 60,
            durationUnit: 'HOURS',
          },
          loginPolicyName: 'updated-policy-name',
          loginPolicyDescription: 'Updated description',
        }),
      );
    });

    it('returns 200 if updateLoginPolicy called with only required fields', async () => {
      const minimalUpdateBody = {
        maxFailedAttempts: 7,
        lockConfiguration: {
          duration: 45,
          durationUnit: 'MINUTES',
        },
      };
      const mockPolicy = createMockPolicy({
        maxFailedAttempts: 7,
        lockConfiguration: {
          duration: 45,
          durationUnit: 'MINUTES',
        },
      });
      mockLoginPolicyService.updateLoginPolicy.mockResolvedValue(mockPolicy);
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: minimalUpdateBody,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(200);
      expect(mockLoginPolicyService.updateLoginPolicy).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          tenantId: tenantId,
          maxFailedAttempts: 7,
          lockConfiguration: {
            duration: 45,
            durationUnit: 'MINUTES',
          },
        }),
      );
    });

    it('returns 404 if updateLoginPolicy throws NotFoundError', async () => {
      mockLoginPolicyService.updateLoginPolicy.mockRejectedValue(
        new NotFoundError('No existing login policy found for tenant'),
      );
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: updateBody,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(404);
    });

    it('returns 400 if updateLoginPolicy called with missing lockConfiguration', async () => {
      const invalidBody = {
        maxFailedAttempts: 5,
      };
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: invalidBody,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 if updateLoginPolicy called with lockDuration less than minimum', async () => {
      const invalidDuration = {
        maxFailedAttempts: 5,
        lockConfiguration: {
          duration: 0,
          durationUnit: 'MINUTES',
        },
      };
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: invalidDuration,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 if updateLoginPolicy called with maxFailedAttempts less than minimum', async () => {
      const invalidAttempts = {
        maxFailedAttempts: 2,
        lockConfiguration: {
          duration: 30,
          durationUnit: 'MINUTES',
        },
      };
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: invalidAttempts,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 401 when principal is missing for updateLoginPolicy', async () => {
      const local = buildServer({ skipPrincipal: true });
      await local.ready();
      try {
        const res = await local.inject({
          method: 'PATCH',
          url: `/tenants/${tenantId.attributes.value}/login-policy/`,
          payload: updateBody,
          headers: {
            'content-type': 'application/json',
            Authorization: 'Bearer test-token',
          },
        });
        // tenantResolutionMiddleware throws UnauthorizedError when principal is missing
        expect(res.statusCode).toBe(401);
      } finally {
        await local.close();
      }
    });

    it('returns 500 if updateLoginPolicy throws an error', async () => {
      mockLoginPolicyService.updateLoginPolicy.mockRejectedValue(new Error('Something went wrong'));
      const res = await fastify.inject({
        method: 'PATCH',
        url: `/tenants/${tenantId.attributes.value}/login-policy/`,
        payload: updateBody,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenantId.attributes.value,
          Authorization: 'Bearer test-token',
        },
      });
      expect(res.statusCode).toBe(500);
    });
  });
});
