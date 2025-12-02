import type { ITenantSessionSettingsService } from '@domain/interfaces/tenant-session-settings-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { NotFoundError, ForbiddenError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http/middleware/authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import { tenantSessionSettingsRoutes } from './tenant-session-settings.route';
import {
  createMockTenantSessionSettingsService,
  createMockAuthorizationService,
} from 'tests/fixtures';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('tenant session settings routes', () => {
  let fastify: FastifyInstance;
  let mockTenantSessionSettingsService: MockedObject<ITenantSessionSettingsService>;
  let mockAuthorizationService: IAuthorizationService;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const mockUserPayload: AppTokenPayload = {
    sessionId: crypto.randomUUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  const principal: Principal = {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
  };

  function createMockTenantSessionSettings() {
    const mockSettings = {
      id: new UUID(),
      createdAt: new Date('2023-01-01T00:00:00.000Z'),
      updatedAt: new Date('2023-01-01T00:00:00.000Z'),
      createdBy: user1Id,
      updatedBy: user1Id,
      attributes: {
        tenantId: tenant1Id,
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      },
      get tenantId(): UUID {
        return this.attributes.tenantId;
      },
      get maxConcurrentSessions(): number {
        return this.attributes.maxConcurrentSessions;
      },
      get maxInactivePeriodSeconds(): number {
        return this.attributes.maxInactivePeriodSeconds;
      },
    };
    return mockSettings;
  }

  let mockDiContainer: IdentityServiceDIContainer;

  beforeEach(async () => {
    mockAuthorizationService = createMockAuthorizationService();
    mockTenantSessionSettingsService = createMockTenantSessionSettingsService();

    // Mock the complete DI container
    mockDiContainer = {
      externalUserService: {} as any,
      termsAndConditionsService: {} as any,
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
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      invitationService: {} as any,
      notificationService: {} as any,
      staffTenantRepo: {} as any,
      tenantSessionSettingsService: mockTenantSessionSettingsService,
      eventLogPublisher: {} as any,
      passwordValidationService: {} as any,
    };

    fastify = buildFastifyTestServer();

    // Mock the DI container
    fastify.decorate('diContainer', mockDiContainer);
    fastify.decorateRequest('diContainer', {
      getter: () => mockDiContainer,
    });

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      request.principal = principal;
    });

    // Apply authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
    });

    fastify.register(tenantSessionSettingsRoutes, { prefix: '/tenants/:tenantId/session-settings' });
    await fastify.ready();
  });

  describe('GET /tenants/:tenantId/session-settings', () => {
    it('should get tenant session settings successfully', async () => {
      const mockSettings = createMockTenantSessionSettings();
      mockTenantSessionSettingsService.getTenantSessionSettings.mockResolvedValue(mockSettings as any);

      const res = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        headers: {
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({
        maxConcurrentSessions: 5,
        maxInactivePeriodSeconds: 3600,
      });

      expect(mockTenantSessionSettingsService.getTenantSessionSettings).toHaveBeenCalledWith(
        principal,
        tenant1Id,
      );
    });

    it('should return 404 when settings not found', async () => {
      mockTenantSessionSettingsService.getTenantSessionSettings.mockRejectedValue(
        new NotFoundError('No existing tenant session settings found for tenant'),
      );

      const res = await fastify.inject({
        method: 'GET',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        headers: {
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 403 when user lacks permission', async () => {
      // Create a new server instance with a different authorization service
      const testFastify = buildFastifyTestServer();
      const forbiddenAuthz = {
        can: vi.fn().mockResolvedValue(false),
        enforceOrThrow: vi.fn().mockRejectedValue(new ForbiddenError('Forbidden')),
      } as any;

      const testDiContainer: IdentityServiceDIContainer = {
        ...mockDiContainer,
        authorizationService: forbiddenAuthz,
      };

      testFastify.decorate('diContainer', testDiContainer);
      testFastify.decorateRequest('diContainer', {
        getter: () => testDiContainer,
      });

      testFastify.addHook('preHandler', async (request, _) => {
        request.userPayload = mockUserPayload;
        request.principal = principal;
      });

      testFastify.register(fastifyAuthz, {
        authorizationService: forbiddenAuthz,
      });

      testFastify.register(tenantSessionSettingsRoutes, { prefix: '/tenants/:tenantId/session-settings' });
      await testFastify.ready();

      const res = await testFastify.inject({
        method: 'GET',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        headers: {
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(403);
      await testFastify.close();
    });

    it('should return 400 for invalid tenant ID format', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/tenants/invalid-uuid/session-settings',
        headers: {
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('PUT /tenants/:tenantId/session-settings', () => {
    const validUpdateRequest = {
      maxConcurrentSessions: 10,
      maxInactivePeriodSeconds: 7200,
    };

    it('should update tenant session settings successfully', async () => {
      const mockSettings = createMockTenantSessionSettings();
      mockSettings.attributes.maxConcurrentSessions = 10;
      mockSettings.attributes.maxInactivePeriodSeconds = 7200;
      mockTenantSessionSettingsService.setTenantSessionSettings.mockResolvedValue(mockSettings as any);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: validUpdateRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toEqual({
        maxConcurrentSessions: 10,
        maxInactivePeriodSeconds: 7200,
      });

      expect(mockTenantSessionSettingsService.setTenantSessionSettings).toHaveBeenCalledWith(
        principal,
        {
          tenantId: tenant1Id,
          maxConcurrentSessions: 10,
          maxInactivePeriodSeconds: 7200,
        },
      );
    });

    it('should return 400 for invalid request body', async () => {
      const invalidRequest = {
        maxConcurrentSessions: 0, // Invalid: must be at least 1
        maxInactivePeriodSeconds: 7200,
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: invalidRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteRequest = {
        maxConcurrentSessions: 10,
        // Missing maxInactivePeriodSeconds
      };

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: incompleteRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should return 404 when tenant not found', async () => {
      mockTenantSessionSettingsService.setTenantSessionSettings.mockRejectedValue(
        new NotFoundError('Tenant not found'),
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: validUpdateRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 403 when user lacks permission', async () => {
      // Create a new server instance with a different authorization service
      const testFastify = buildFastifyTestServer();
      const forbiddenAuthz = {
        can: vi.fn().mockResolvedValue(false),
        enforceOrThrow: vi.fn().mockRejectedValue(new ForbiddenError('Forbidden')),
      } as any;

      const testDiContainer: IdentityServiceDIContainer = {
        ...mockDiContainer,
        authorizationService: forbiddenAuthz,
      };

      testFastify.decorate('diContainer', testDiContainer);
      testFastify.decorateRequest('diContainer', {
        getter: () => testDiContainer,
      });

      testFastify.addHook('preHandler', async (request, _) => {
        request.userPayload = mockUserPayload;
        request.principal = principal;
      });

      testFastify.register(fastifyAuthz, {
        authorizationService: forbiddenAuthz,
      });

      testFastify.register(tenantSessionSettingsRoutes, { prefix: '/tenants/:tenantId/session-settings' });
      await testFastify.ready();

      const res = await testFastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: validUpdateRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(403);
      await testFastify.close();
    });

    it('should return 400 for invalid tenant ID format', async () => {
      const res = await fastify.inject({
        method: 'PUT',
        url: '/tenants/invalid-uuid/session-settings',
        payload: validUpdateRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should handle large values correctly', async () => {
      const largeValueRequest = {
        maxConcurrentSessions: 1000,
        maxInactivePeriodSeconds: 86400, // 24 hours
      };

      const mockSettings = createMockTenantSessionSettings();
      mockSettings.attributes.maxConcurrentSessions = 1000;
      mockSettings.attributes.maxInactivePeriodSeconds = 86400;
      mockTenantSessionSettingsService.setTenantSessionSettings.mockResolvedValue(mockSettings as any);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/tenants/${tenant1Id.attributes.value}/session-settings`,
        payload: largeValueRequest,
        headers: {
          'content-type': 'application/json',
          'x-tenant-id': tenant1Id.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.maxConcurrentSessions).toBe(1000);
      expect(body.maxInactivePeriodSeconds).toBe(86400);
    });
  });
});

