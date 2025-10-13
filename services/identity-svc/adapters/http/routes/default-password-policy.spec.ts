import type { DefaultPasswordPolicyDTO } from '@app/dtos/defaultPasswordPolicy';
import type {
  UpdateDefaultPasswordPolicyPayload,
  IDefaultPasswordPolicyService,
} from '@domain/interfaces/default-password-service';
import type { IAuthorizationService } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http/middleware/authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import { DefaultPasswordPolicy } from '@domain/entities/default-password-policy';
import defaultPasswordPolicyRoutes from './default-password-policy';

describe('default password policy routes', () => {
  let fastify: FastifyInstance;
  let mockDefaultPasswordPolicyService: IDefaultPasswordPolicyService & Record<string, any>;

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

  function buildUpdatePayload(
    overrides: Partial<UpdateDefaultPasswordPolicyPayload> = {},
  ): UpdateDefaultPasswordPolicyPayload {
    return {
      minLength: 8,
      maxLength: 128,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSpecialChar: false,
      history: { enabled: true, count: 5 },
      maxAge: { enabled: true, days: 90 },
      minAge: { enabled: true, days: 1 },
      requireChangeOnFirstLogin: true,
      ...overrides,
    };
  }

  function buildMockDefaultPasswordPolicy(
    attrs: UpdateDefaultPasswordPolicyPayload,
  ): DefaultPasswordPolicy {
    return new DefaultPasswordPolicy(
      {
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
      {
        id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userId,
        updatedBy: userId,
      },
    );
  }

  beforeEach(async () => {
    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockDefaultPasswordPolicyService = {
      getDefaultPasswordPolicy: vi.fn(),
      updateDefaultPasswordPolicy: vi.fn(),
    } as any;

    const mockDiContainer: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      entraUserService: {} as any,
      entraAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: {} as any,
      roleService: {} as any,
      authorizationService: mockAuthorizationService,
      authorizationManagementService: {} as any,
      moduleService: {} as any,
      userMfaService: {} as any,
      user2FaService: {} as any,
      staffService: {} as any,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: mockDefaultPasswordPolicyService,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any,
    };

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', mockDiContainer);

    // Add authentication middleware
    fastify.addHook('preHandler', async (request, _) => {
      // Only set userPayload if authorization header is present
      const authHeader = request.headers.authorization;
      if (authHeader != null && authHeader.trim() !== '') {
        request.userPayload = mockUserPayload;
      }
    });

    // Add authorization middleware
    fastify.addHook('preHandler', async (request, _) => {
      // Set principal based on userPayload
      if (request.userPayload) {
        (request as any).principal = {
          authenticated: true,
          userId,
          tenantId,
        };
      } else {
        (request as any).principal = {
          authenticated: false,
          userId: new UUID('00000000-0000-0000-0000-000000000000'),
          tenantId: new UUID('00000000-0000-0000-0000-000000000000'),
        };
      }
    });

    fastify.register(fastifyAuthz, { authorizationService: mockAuthorizationService });
    fastify.register(defaultPasswordPolicyRoutes);
    await fastify.ready();
  });

  describe('GET /', () => {
    it('returns 200 with default password policy', async () => {
      const payload = buildUpdatePayload();
      const mockEntity = buildMockDefaultPasswordPolicy(payload);
      (mockDefaultPasswordPolicyService.getDefaultPasswordPolicy as any).mockResolvedValue(
        mockEntity,
      );

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(200);
      const body: DefaultPasswordPolicyDTO = JSON.parse(res.body);
      expect(body.id).toBe(mockEntity.id.attributes.value);
      expect(body.attributes.minLength).toBe(payload.minLength);
      expect(body.attributes.maxLength).toBe(payload.maxLength);
      expect(body.attributes.history).toMatchObject({ enabled: true, count: 5 });
      expect(body.attributes.maxAge).toMatchObject({ enabled: true, days: 90 });
      expect(body.attributes.minAge).toMatchObject({ enabled: true, days: 1 });
      expect(mockDefaultPasswordPolicyService.getDefaultPasswordPolicy).toHaveBeenCalledWith({
        authenticated: true,
        userId,
        tenantId,
      });
    });

    it('returns 401 when no authorization header is provided', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(401); // Due to authentication/authorization failing
    });

    it('maps domain NotFoundError to 404', async () => {
      (mockDefaultPasswordPolicyService.getDefaultPasswordPolicy as any).mockRejectedValue(
        new NotFoundError('Default password policy not found'),
      );

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
    });

    it('handles service errors properly', async () => {
      (mockDefaultPasswordPolicyService.getDefaultPasswordPolicy as any).mockRejectedValue(
        new Error('Internal service error'),
      );

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(500);
    });
  });

  describe('PUT /', () => {
    it('updates default password policy successfully', async () => {
      const payload = buildUpdatePayload({
        minLength: 10,
        maxLength: 20,
        requireSpecialChar: true,
      });
      const mockEntity = buildMockDefaultPasswordPolicy(payload);
      (mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy as any).mockResolvedValue(
        mockEntity,
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(200);
      const body: DefaultPasswordPolicyDTO = JSON.parse(res.body);
      expect(body).toMatchObject({
        id: mockEntity.id.attributes.value,
        attributes: {
          minLength: payload.minLength,
          maxLength: payload.maxLength,
          requireSpecialChar: payload.requireSpecialChar,
        },
      });
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).toHaveBeenCalledWith(
        payload,
        { authenticated: true, userId, tenantId },
      );
    });

    it('updates with minimal payload (disabled features)', async () => {
      const payload = buildUpdatePayload({
        history: { enabled: false },
        maxAge: { enabled: false },
        minAge: { enabled: false },
        requireChangeOnFirstLogin: false,
      });
      const mockEntity = buildMockDefaultPasswordPolicy(payload);
      (mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy as any).mockResolvedValue(
        mockEntity,
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(200);
      const body: DefaultPasswordPolicyDTO = JSON.parse(res.body);
      expect(body.attributes.history.enabled).toBe(false);
      expect(body.attributes.history.count).toBeNull(); // Pin DTO null for disabled features
      expect(body.attributes.maxAge.enabled).toBe(false);
      expect(body.attributes.maxAge.days).toBeNull(); // Pin DTO null for disabled features
      expect(body.attributes.minAge.enabled).toBe(false);
      expect(body.attributes.minAge.days).toBeNull(); // Pin DTO null for disabled features
      expect(body.attributes.requireChangeOnFirstLogin).toBe(false);
    });

    it('returns 400 on validation error (BadValueError)', async () => {
      const payload = buildUpdatePayload({ minLength: 12, maxLength: 10 });
      // No longer need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
      expect(body.message).toContain('maxLength must be greater than or equal to minLength');
    });

    it('returns 400 when minLength is less than 8 (schema validation)', async () => {
      const payload = buildUpdatePayload({ minLength: 6 });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when maxLength exceeds 256 (schema validation)', async () => {
      const payload = buildUpdatePayload({ maxLength: 300 });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when history count is less than 1 (schema validation)', async () => {
      const payload = buildUpdatePayload({
        history: { enabled: true, count: 0 },
      });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when history count exceeds 24 (schema validation)', async () => {
      const payload = buildUpdatePayload({
        history: { enabled: true, count: 25 },
      });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when maxAge days exceeds 365 (schema validation)', async () => {
      const payload = buildUpdatePayload({
        maxAge: { enabled: true, days: 400 },
      });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when minAge days exceeds 90 (schema validation)', async () => {
      const payload = buildUpdatePayload({
        minAge: { enabled: true, days: 100 },
      });

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 when payload is missing required fields', async () => {
      const incompletePayload = {
        minLength: 8,
        // Missing other required fields
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload: incompletePayload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      expect(mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy).not.toHaveBeenCalled();
    });

    it('returns 401 when no authorization header is provided', async () => {
      const payload = buildUpdatePayload();

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
        },
      });

      expect(res.statusCode).toBe(401); // Due to authentication/authorization failing
    });

    it('handles optional fields correctly when history is enabled without count', async () => {
      const payload = buildUpdatePayload({
        history: { enabled: true },
      });
      // No longer need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.message).toContain(
        'Password history count is required when history enforcement is enabled',
      );
    });

    it('handles optional fields correctly when maxAge is enabled without days', async () => {
      const payload = buildUpdatePayload({
        maxAge: { enabled: true },
      });
      // No longer need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.message).toContain(
        'Maximum password age days is required when maximum age is enabled',
      );
    });

    it('handles optional fields correctly when minAge is enabled without days', async () => {
      const payload = buildUpdatePayload({
        minAge: { enabled: true },
      });
      // No longer need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.message).toContain(
        'Minimum password age days is required when minimum age is enabled',
      );
    });

    it('handles service errors properly', async () => {
      const payload = buildUpdatePayload();
      (mockDefaultPasswordPolicyService.updateDefaultPasswordPolicy as any).mockRejectedValue(
        new Error('Internal service error'),
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(500);
    });

    it('validates complex business logic scenarios', async () => {
      const payload = buildUpdatePayload({
        minAge: { enabled: true, days: 30 },
        maxAge: { enabled: true, days: 25 }, // Invalid: minAge > maxAge
      });
      // No longer need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.message).toContain(
        'Minimum password age cannot be greater than or equal to maximum password age',
      );
    });

    it('rejects when minAge equals maxAge (not allowed)', async () => {
      const payload = buildUpdatePayload({
        minAge: { enabled: true, days: 30 },
        maxAge: { enabled: true, days: 30 }, // Equal values should be rejected
      });
      // No need to mock service since route validation catches this first

      const res = await fastify.inject({
        method: 'PUT',
        url: '/',
        payload,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-token',
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty('message');
      expect(body.message).toContain(
        'Minimum password age cannot be greater than or equal to maximum password age',
      );
    });
  });
});
