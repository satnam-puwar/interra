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

  // Provide a full DI container mock to satisfy type requirements
  function buildDiContainer(notificationService: any): IdentityServiceDIContainer {
    // Minimal stub implementations for required services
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
      staffService: stub,
      invitationService: stub,
      notificationService,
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
    // Add principal property to requests as expected by the route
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

  it('GET /notification-preferences returns preferences', async () => {
    const validUuid = userPayload.userId.attributes.value;
    const mockPrefs = {
      userId: validUuid,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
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
          createdAt: new Date('2025-09-18T00:00:00.000Z'),
          updatedAt: new Date('2025-09-18T00:00:00.000Z'),
        },
      ],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    notificationService.getNotificationPreferences.mockResolvedValue(mockPrefs);
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'GET',
      url: '/notification-preferences',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    // Only check fields present in the HTTP response schema
    expect(JSON.parse(res.body)).toMatchObject({
      emailEnabled: mockPrefs.emailEnabled,
      smsEnabled: mockPrefs.smsEnabled,
      inAppEnabled: mockPrefs.inAppEnabled,
      phoneVerified: mockPrefs.phoneVerified,
      emailVerified: mockPrefs.emailVerified,
      primaryEmail: mockPrefs.primaryEmail,
      primaryPhoneNumber: mockPrefs.primaryPhoneNumber,
      categories: mockPrefs.categories.map(cat => ({
        categoryId: cat.categoryId,
        categoryName: cat.categoryName,
        categoryCode: cat.categoryCode,
        severity: cat.severity,
        description: cat.description,
        emailOverride: cat.emailOverride,
        smsOverride: cat.smsOverride,
        inAppOverride: cat.inAppOverride,
      })),
    });
  });

  it('PUT /notification-preferences/update updates preferences', async () => {
    const validUuid = userPayload.userId.attributes.value;
    const mockRequest = {
      userId: validUuid,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      categories: [
        {
          categoryId: validUuid,
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
          createdAt: new Date('2025-09-18T00:00:00.000Z'),
          updatedAt: new Date('2025-09-18T00:00:00.000Z'),
        },
      ],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    const mockResponse = {
      ...mockRequest,
      categories: [
        {
          ...mockRequest.categories[0],
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
        },
      ],
    };
    notificationService.updateNotificationPreferences.mockResolvedValue(mockResponse);
    const token = generateAuthToken(userPayload.userId);
    const res = await fastify.inject({
      method: 'PUT',
      url: '/notification-preferences/update',
      payload: {
        ...mockRequest,
        // Dates must be sent as ISO strings in HTTP requests
        createdAt: mockRequest.createdAt.toISOString(),
        updatedAt: mockRequest.updatedAt.toISOString(),
        categories: mockRequest.categories.map(cat => ({
          ...cat,
          createdAt: cat.createdAt.toISOString(),
          updatedAt: cat.updatedAt.toISOString(),
        })),
      },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    // Only check fields present in the HTTP response schema
    expect(JSON.parse(res.body)).toMatchObject({
      emailEnabled: mockResponse.emailEnabled,
      smsEnabled: mockResponse.smsEnabled,
      inAppEnabled: mockResponse.inAppEnabled,
      phoneVerified: mockResponse.phoneVerified,
      emailVerified: mockResponse.emailVerified,
      primaryEmail: mockResponse.primaryEmail,
      primaryPhoneNumber: mockResponse.primaryPhoneNumber,
      categories: mockResponse.categories.map(cat => ({
        categoryId: cat.categoryId,
        categoryName: cat.categoryName,
        categoryCode: cat.categoryCode,
        severity: cat.severity,
        description: cat.description,
        emailOverride: cat.emailOverride,
        smsOverride: cat.smsOverride,
        inAppOverride: cat.inAppOverride,
      })),
    });
  });
});
