import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildFastifyTestServer } from '../tests/server-factory';
import notificationRoutes from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AppTokenPayload } from '@intterra/http';
import jwt from 'jsonwebtoken';
import type { IdentityServiceDIContainer } from '../../../di';

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: new UUID().attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: [],
  };
}

function generateAuthToken(userId: UUID): string {
  const jwtSecret = 'test-secret';
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      externalAuthUserId: new UUID().attributes.value,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

describe('notification routes', () => {
  let fastify: FastifyInstance;
  let notificationService: any;
  let userPayload: AppTokenPayload;

  function buildDiContainer(notificationService: any): IdentityServiceDIContainer {
    const stub: any = new Proxy({}, { get: () => vi.fn() });
    return {
      externalUserService: stub,
      externalAuthRepo: stub,
      entraUserService: stub,
      entraAuthRepo: stub,
      tenantService: stub,
      userService: stub,
      groupService: stub,
      roleService: stub,
      authorizationService: stub,
      authorizationManagementService: stub,
      moduleService: stub,
      userMfaService: stub,
      user2FaService: stub,
      staffService: stub,
      staffTenantRepo: stub,
      invitationService: stub,
      notificationService,
      termsAndConditionsService: stub,
      passwordPolicy: stub,
      defaultPasswordPolicy: stub,
    };
  }

  beforeEach(async () => {
    notificationService = {
      getNotificationPreferences: vi.fn(),
      updateNotificationPreferences: vi.fn(),
    };
    userPayload = createMockUserPayload();
    fastify = buildFastifyTestServer();
    const diContainer = buildDiContainer(notificationService);
    fastify.decorate('diContainer', diContainer);
    fastify.decorateRequest('diContainer', { getter: () => diContainer });
    fastify.decorateRequest('userPayload', { getter: () => userPayload });
    fastify.decorateRequest('principal', {
      getter: function () {
        return {
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        };
      },
    });
    fastify.register(notificationRoutes);
    await fastify.ready();
  });

  it('GET /:userId/notification-preferences returns preferences', async () => {
    const validUuid = userPayload.userId.attributes.value;
    const mockPrefs = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: new UUID(validUuid),
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    notificationService.getNotificationPreferences.mockResolvedValue(mockPrefs);
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'GET',
      url: `/${validUuid}/notification-preferences`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: validUuid,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    });
  });

  it('GET /:userId/notification-preferences returns 404 if not found', async () => {
    notificationService.getNotificationPreferences.mockResolvedValue(null);
    const validUuid = userPayload.userId.attributes.value;
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'GET',
      url: `/${validUuid}/notification-preferences`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
    expect(JSON.parse(res.body).message).toMatch(/not found/i);
  });

  it('PUT /notification-preferences/update updates preferences', async () => {
    const validUuid = userPayload.userId.attributes.value;
    const mockRequest = {
      userId: validUuid,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: validUuid,
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    const mockResponse = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: new UUID(validUuid),
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    notificationService.updateNotificationPreferences.mockResolvedValue(mockResponse);
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'PUT',
      url: '/notification-preferences/update',
      payload: mockRequest,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: validUuid,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    });
  });

  it('PUT /notification-preferences/update returns 400 if update fails', async () => {
    notificationService.updateNotificationPreferences.mockResolvedValue(null);
    const validUuid = userPayload.userId.attributes.value;
    const mockRequest = {
      userId: validUuid,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: validUuid,
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'PUT',
      url: '/notification-preferences/update',
      payload: mockRequest,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).message).toMatch(/failed to update/i);
  });
});
