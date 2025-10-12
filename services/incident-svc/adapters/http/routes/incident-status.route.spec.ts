import type { IIncidentStatusService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import incidentStatusRoutes from './incident-status.route';

const jwtSecret = 'test-secret-key-for-testing-purposes-only';

// Helper function to generate JWT token
function generateAuthToken(userId: UUID, tenantId: UUID): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      tenantId: tenantId.attributes.value,
      externalAuthUserId: crypto.randomUUID(),
      iat: Math.floor(Date.now() / 1000),
      roles: ['administrator'],
    },
    jwtSecret,
  );
}

describe('incident status routes', () => {
  let fastify: FastifyInstance;
  let mockIncidentStatusService: MockedObject<IIncidentStatusService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleIncidentStatusListResponse = {
    incidentStatuses: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        value: 'Active',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        value: 'Closed',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        value: 'Pending',
      },
    ],
  };

  const expectedSerializedResponse = {
    incidentStatuses: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Active',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        value: 'Closed',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        value: 'Pending',
      },
    ],
  };

  beforeEach(async () => {
    // Set JWT_SECRET for tests
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    // Mock the incident status service
    mockIncidentStatusService = {
      getIncidentStatuses: vi.fn(),
    };

    // Mock the complete DI container
    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      incidentStatusService: mockIncidentStatusService,
    };

    // Build the test server
    fastify = buildFastifyTestServer();

    // Register authentication middleware
    fastify.register(fastifyAuthn, {
      ignoreRoute: (request: any) => {
        return request.url.startsWith('/docs');
      },
      validateToken: () => true,
    });

    // Register authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
    });

    // Decorate with the mocked DI container
    fastify.decorate('diContainer', mockDiContainer as IncidentServiceDIContainer);

    // Register the routes
    fastify.register(incidentStatusRoutes, { prefix: '/incident-statuses' });

    await fastify.ready();
  });

  describe('GET /incident-statuses', () => {
    it('should return list of incident statuses successfully', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(
        sampleIncidentStatusListResponse,
      );
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.incidentStatuses).toHaveLength(3);
      expect(responseBody.incidentStatuses[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Active',
      });

      const [[tenantIdArg, principalArg]] =
        mockIncidentStatusService.getIncidentStatuses.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no incident statuses exist', async () => {
      const emptyResponse = { incidentStatuses: [] };
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.incidentStatuses).toHaveLength(0);

      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should handle incident statuses with special characters', async () => {
      const responseWithSpecialChars = {
        incidentStatuses: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            value: 'Status with "quotes" & <tags>',
          },
        ],
      };

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentStatuses[0].value).toBe('Status with "quotes" & <tags>');
    });

    it('should handle large number of incident statuses', async () => {
      const manyIncidentStatuses = Array(50)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          value: `Status ${index + 1}`,
        }));

      const largeResponse = { incidentStatuses: manyIncidentStatuses };
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentStatuses).toHaveLength(50);
      expect(responseBody.incidentStatuses[0].value).toBe('Status 1');
      expect(responseBody.incidentStatuses[49].value).toBe('Status 50');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentStatusService.getIncidentStatuses).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentStatusService.getIncidentStatuses).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockRejectedValue(
        new Error('Insufficient permissions'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalled();
    });

    it('should use correct tenant ID from authenticated user', async () => {
      const differentUserId = new UUID('67498291-cd19-4d59-a9a9-826c467812ee');
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(differentUserId, differentTenantId);

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue({ incidentStatuses: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${differentToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          tenantId: differentTenantId,
        }),
      );
    });

    it('should use correct tenant ID from X-Tenant-ID header', async () => {
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(user1Id, tenant1Id);

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue({ incidentStatuses: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${differentToken}`,
          'X-Tenant-ID': differentTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
    });

    it('should handle concurrent requests', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(
        sampleIncidentStatusListResponse,
      );
      const token = generateAuthToken(user1Id, tenant1Id);

      const [response1, response2, response3] = await Promise.all([
        fastify.inject({
          method: 'GET',
          url: '/incident-statuses',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/incident-statuses',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/incident-statuses',
          headers: { authorization: `Bearer ${token}` },
        }),
      ]);

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);
      expect(response3.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);
      const body3 = JSON.parse(response3.body);

      expect(body1).toEqual(expectedSerializedResponse);
      expect(body2).toEqual(expectedSerializedResponse);
      expect(body3).toEqual(expectedSerializedResponse);

      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledTimes(3);
    });

    it('should return correct Content-Type header', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(
        sampleIncidentStatusListResponse,
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
    });

    it('should handle service returning inconsistent data gracefully', async () => {
      // Service shouldn't return this, but testing defensive programming
      const inconsistentResponse = {
        incidentStatuses: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            value: 'Valid Status',
          },
          {
            // Missing required fields - testing error handling
            id: new UUID('550e8400-e29b-41d4-a716-446655440009'),
          } as any,
        ],
      };

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(inconsistentResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      // Schema validation should catch the inconsistent response and return 500
      expect(response.statusCode).toBe(500);
    });

    it('should pass principal object with correct structure to service', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue({ incidentStatuses: [] });

      await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledWith(
        tenant1Id,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );

      const [[tenantIdArg, principalArg]] =
        mockIncidentStatusService.getIncidentStatuses.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg.userId).toBeInstanceOf(UUID);
      expect(principalArg.tenantId).toBeInstanceOf(UUID);
      expect(principalArg.authenticated).toBe(true);
    });

    it('should handle empty response from service', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue({ incidentStatuses: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentStatuses).toEqual([]);
    });

    it('should maintain response format consistency across calls', async () => {
      const response1Data = {
        incidentStatuses: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440001'),
            value: 'Status1',
          },
        ],
      };
      const response2Data = { incidentStatuses: [] };

      mockIncidentStatusService.getIncidentStatuses
        .mockResolvedValueOnce(response1Data)
        .mockResolvedValueOnce(response2Data);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      // Both should have the same structure
      expect(body1).toHaveProperty('incidentStatuses');
      expect(body2).toHaveProperty('incidentStatuses');
      expect(Array.isArray(body1.incidentStatuses)).toBe(true);
      expect(Array.isArray(body2.incidentStatuses)).toBe(true);
    });
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should validate OpenAPI schema against response', async () => {
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue(
        sampleIncidentStatusListResponse,
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);

      // Validate response matches expected schema structure
      expect(responseBody).toHaveProperty('incidentStatuses');
      expect(Array.isArray(responseBody.incidentStatuses)).toBe(true);

      responseBody.incidentStatuses.forEach((item: any) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('value');
        expect(typeof item.id).toBe('string');
        expect(typeof item.value).toBe('string');
      });
    });

    it('should handle malformed authorization headers gracefully', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: 'Invalid-Format',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentStatusService.getIncidentStatuses).not.toHaveBeenCalled();
    });
  });
});
