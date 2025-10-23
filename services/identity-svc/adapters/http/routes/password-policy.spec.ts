import type { PasswordPolicyDTO } from '@app/dtos/passwordPolicy';
import type {
  UpdatePasswordPolicyPayload,
  IPasswordPolicyService,
} from '@domain/interfaces/password-service';
import type { IAuthorizationService } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http/middleware/authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import passwordPolicyRoutes from './password-policy';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

vi.mock('@app/dtos/passwordPolicy', () => {
  return {
    transformPasswordPolicyToDTO: (entity: any): any => {
      return {
        id: entity.id.attributes.value,
        createdAt: entity.createdAt.toISOString(),
        updatedAt: entity.updatedAt.toISOString(),
        createdBy: entity.createdBy.attributes.value,
        updatedBy: entity.updatedBy.attributes.value,
        attributes: {
          minLength: entity.attributes.minLength,
          maxLength: entity.attributes.maxLength,
          requireUppercase: entity.attributes.requireUppercase,
          requireLowercase: entity.attributes.requireLowercase,
          requireNumber: entity.attributes.requireNumber,
          requireSpecialChar: entity.attributes.requireSpecialChar,
          history: {
            enabled: entity.attributes.enforceHistory,
            count: entity.attributes.historyCount,
          },
          maxAge: {
            enabled: entity.attributes.enableMaxAge,
            days: entity.attributes.maxAgeDays,
          },
          minAge: {
            enabled: entity.attributes.enableMinAge,
            days: entity.attributes.minAgeDays,
          },
          requireChangeOnFirstLogin: entity.attributes.requireChangeOnFirstLogin,
          // Route response schema currently includes `id` inside attributes
          id: entity.id.attributes.value,
        },
      };
    },
  };
});

describe('password policy routes', () => {
  let fastify: FastifyInstance;
  let mockPasswordPolicyService: IPasswordPolicyService & Record<string, any>;
  let mockGetAuthenticatedUser: any;

  const userId = new UUID('550e8400-e29b-41d4-a716-446655440010');
  const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c46781299');

  const mockUserPayload: AppTokenPayload = {
    sessionId: crypto.randomUUID(),
    userId,
    tenantId,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  function buildPayload(
    overrides: Partial<UpdatePasswordPolicyPayload> = {},
  ): UpdatePasswordPolicyPayload {
    return {
      id: '550e8400-e29b-41d4-a716-446655440022',
      minLength: 8,
      maxLength: 12,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: true,
      history: { enabled: true, count: 5 },
      maxAge: { enabled: true, days: 90 },
      minAge: { enabled: true, days: 30 },
      requireChangeOnFirstLogin: false,
      ...overrides,
    } as UpdatePasswordPolicyPayload;
  }

  function buildMockPolicy(attrs: UpdatePasswordPolicyPayload): any {
    return {
      id: new UUID('550e8400-e29b-41d4-a716-446655440099'),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: userId,
      updatedBy: userId,
      attributes: {
        minLength: attrs.minLength,
        maxLength: attrs.maxLength,
        requireUppercase: attrs.requireUppercase,
        requireLowercase: attrs.requireLowercase,
        requireNumber: attrs.requireNumber,
        requireSpecialChar: attrs.requireSpecialChar,
        enforceHistory: attrs.history.enabled,
        historyCount: attrs.history.enabled ? (attrs.history.count as number) : null,
        enableMaxAge: attrs.maxAge.enabled,
        maxAgeDays: attrs.maxAge.enabled ? (attrs.maxAge.days as number) : null,
        enableMinAge: attrs.minAge.enabled,
        minAgeDays: attrs.minAge.enabled ? (attrs.minAge.days as number) : null,
        requireChangeOnFirstLogin: attrs.requireChangeOnFirstLogin,
      },
    };
  }

  beforeEach(async () => {
    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockPasswordPolicyService = {
      updatePasswordPolicy: vi.fn(),
      getPasswordPoliciesByTenantId: vi.fn(),
    } as any;

    const mockDiContainer: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: {} as any,
      entraAuthRepo: {} as any,
      entraUserService: {} as any,
      roleService: {} as any,
      authorizationService: mockAuthorizationService,
      authorizationManagementService: {} as any,
      moduleService: {} as any,
      userMfaService: {} as any,
      user2FaService: {} as any,
      staffService: {} as any,
      passwordPolicy: mockPasswordPolicyService,
      defaultPasswordPolicy: {} as any,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any,
      staffTenantRepo: {} as any,
    };

    const { getAuthenticatedUser } = await import('@intterra/http');
    mockGetAuthenticatedUser = getAuthenticatedUser as any;
    mockGetAuthenticatedUser.mockReturnValue(mockUserPayload);

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', mockDiContainer);
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      // Provide principal expected by routes and authz middleware
      request.principal = {
        authenticated: true,
        userId,
        tenantId,
      } as any;
    });
    fastify.register(fastifyAuthz, { authorizationService: mockAuthorizationService });
    // Register with dynamic path parameter so route schema param validation succeeds
    fastify.register(passwordPolicyRoutes, {
      prefix: `/tenants/:tenantId/password-policy`,
    });
    await fastify.ready();
  });

  describe('PUT /tenants/:tenantId/password-policy', () => {
    it('creates password policy successfully', async () => {
      const payload = buildPayload();
      const mockEntity = buildMockPolicy(payload);
      (mockPasswordPolicyService.updatePasswordPolicy as any).mockResolvedValue(mockEntity);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenantId.attributes.value}/password-policy/`,
        payload,
        headers: { 'content-type': 'application/json' },
      });

      expect(res.statusCode).toBe(200);
      const body: PasswordPolicyDTO = JSON.parse(res.body);
      expect(body).toMatchObject({
        id: mockEntity.id.attributes.value,
        attributes: {
          minLength: payload.minLength,
          maxLength: payload.maxLength,
          requireUppercase: true,
        },
      });
      expect(mockPasswordPolicyService.updatePasswordPolicy).toHaveBeenCalled();
    });

    it('returns 400 on validation error (BadValueError)', async () => {
      // Schema-valid but logically invalid for service (maxLength < minLength)
      const payload = buildPayload({ minLength: 12, maxLength: 10 });
      (mockPasswordPolicyService.updatePasswordPolicy as any).mockRejectedValue(
        new BadValueError('Maximum length must be greater than or equal to minimum length'),
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenantId.attributes.value}/password-policy/`,
        payload,
        headers: { 'content-type': 'application/json' },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
    });
  });

  describe('GET /tenants/:tenantId/password-policy', () => {
    it('returns 200 with password policy', async () => {
      const payload = buildPayload();
      const mockEntity = buildMockPolicy(payload);
      (mockPasswordPolicyService.getPasswordPoliciesByTenantId as any).mockResolvedValue(
        mockEntity,
      );

      const res = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/password-policy/`,
      });

      expect(res.statusCode).toBe(200);
      const body: PasswordPolicyDTO = JSON.parse(res.body);
      expect(body.id).toBe(mockEntity.id.attributes.value);
      expect(body.attributes.minLength).toBe(payload.minLength);
      expect(body.attributes.history).toMatchObject({ enabled: true, count: 5 });
    });

    it('returns 404 when password policy not found', async () => {
      (mockPasswordPolicyService.getPasswordPoliciesByTenantId as any).mockResolvedValue(null);

      const res = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/password-policy/`,
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
    });

    it('maps domain NotFoundError to 404', async () => {
      (mockPasswordPolicyService.getPasswordPoliciesByTenantId as any).mockRejectedValue(
        new NotFoundError('not found'),
      );

      const res = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenantId.attributes.value}/password-policy/`,
      });

      expect(res.statusCode).toBe(404);
    });
  });
});
