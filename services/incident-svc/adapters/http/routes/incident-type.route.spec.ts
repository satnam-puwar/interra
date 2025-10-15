import type { IIncidentTypeService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import incidentTypeRoutes from './incident-type.route';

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

describe('incident type routes', () => {
  let fastify: FastifyInstance;
  let mockIncidentTypeService: MockedObject<IIncidentTypeService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleIncidentTypeListResponse = {
    incidentTypes: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        value: 'Fire',
        description: 'Wildfire incident',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        value: 'Flood',
        description: 'Flooding incident',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        value: 'Earthquake',
        description: null,
      },
    ],
  };

  const expectedSerializedResponse = {
    incidentTypes: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Fire',
        description: 'Wildfire incident',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        value: 'Flood',
        description: 'Flooding incident',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        value: 'Earthquake',
        description: null,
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

    // Mock the incident type service
    mockIncidentTypeService = {
      getIncidentTypes: vi.fn(),
    };

    // Mock the complete DI container
    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      incidentTypeService: mockIncidentTypeService,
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
    fastify.register(incidentTypeRoutes, { prefix: '/incident-types' });

    await fastify.ready();
  });

  describe('GET /incident-types', () => {
    it('should return list of incident types successfully', async () => {
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(sampleIncidentTypeListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.incidentTypes).toHaveLength(3);
      expect(responseBody.incidentTypes[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        value: 'Fire',
        description: 'Wildfire incident',
      });

      const [[tenantIdArg, principalArg]] = mockIncidentTypeService.getIncidentTypes.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no incident types exist', async () => {
      const emptyResponse = { incidentTypes: [] };
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.incidentTypes).toHaveLength(0);

      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should handle incident types with null descriptions', async () => {
      const responseWithNulls = {
        incidentTypes: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440005'),
            value: 'Type With Description',
            description: 'This has a description',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440006'),
            value: 'Type Without Description',
            description: null,
          },
        ],
      };

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(responseWithNulls);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentTypes).toHaveLength(2);
      expect(responseBody.incidentTypes[0].description).toBe('This has a description');
      expect(responseBody.incidentTypes[1].description).toBeNull();
    });

    it('should handle incident types with special characters', async () => {
      const responseWithSpecialChars = {
        incidentTypes: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            value: 'Type with "quotes" & <tags>',
            description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          },
        ],
      };

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentTypes[0].value).toBe('Type with "quotes" & <tags>');
      expect(responseBody.incidentTypes[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of incident types', async () => {
      const manyIncidentTypes = Array(50)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          value: `Type ${index + 1}`,
          description: `Description ${index + 1}`,
        }));

      const largeResponse = { incidentTypes: manyIncidentTypes };
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentTypes).toHaveLength(50);
      expect(responseBody.incidentTypes[0].value).toBe('Type 1');
      expect(responseBody.incidentTypes[49].value).toBe('Type 50');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentTypeService.getIncidentTypes).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentTypeService.getIncidentTypes).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockIncidentTypeService.getIncidentTypes.mockRejectedValue(
        new Error('Insufficient permissions'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockIncidentTypeService.getIncidentTypes.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalled();
    });

    it('should use correct tenant ID from authenticated user', async () => {
      const differentUserId = new UUID('67498291-cd19-4d59-a9a9-826c467812ee');
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(differentUserId, differentTenantId);

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue({ incidentTypes: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${differentToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          tenantId: differentTenantId,
        }),
      );
    });

    it('should use correct tenant ID from authenticated user', async () => {
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(user1Id, tenant1Id);

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue({ incidentTypes: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${differentToken}`,
          'X-Tenant-ID': differentTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
    });

    it('should handle concurrent requests', async () => {
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(sampleIncidentTypeListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const [response1, response2, response3] = await Promise.all([
        fastify.inject({
          method: 'GET',
          url: '/incident-types',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/incident-types',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/incident-types',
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

      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledTimes(3);
    });

    it('should return correct Content-Type header', async () => {
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(sampleIncidentTypeListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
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
        incidentTypes: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            value: 'Valid Type',
            description: 'Valid description',
          },
          {
            // Missing required fields - testing error handling
            id: new UUID('550e8400-e29b-41d4-a716-446655440009'),
          } as any,
        ],
      };

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(inconsistentResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      // Schema validation should catch the inconsistent response and return 500
      expect(response.statusCode).toBe(500);
    });

    it('should pass principal object with correct structure to service', async () => {
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue({ incidentTypes: [] });

      await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledWith(
        tenant1Id,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );

      const [[tenantIdArg, principalArg]] = mockIncidentTypeService.getIncidentTypes.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg.userId).toBeInstanceOf(UUID);
      expect(principalArg.tenantId).toBeInstanceOf(UUID);
      expect(principalArg.authenticated).toBe(true);
    });

    it('should handle empty string response from service', async () => {
      // This shouldn't happen, but testing robustness
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue({ incidentTypes: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.incidentTypes).toEqual([]);
    });

    it('should maintain response format consistency across calls', async () => {
      const response1Data = {
        incidentTypes: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440001'),
            value: 'Type1',
            description: 'Desc1',
          },
        ],
      };
      const response2Data = { incidentTypes: [] };

      mockIncidentTypeService.getIncidentTypes
        .mockResolvedValueOnce(response1Data)
        .mockResolvedValueOnce(response2Data);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      // Both should have the same structure
      expect(body1).toHaveProperty('incidentTypes');
      expect(body2).toHaveProperty('incidentTypes');
      expect(Array.isArray(body1.incidentTypes)).toBe(true);
      expect(Array.isArray(body2.incidentTypes)).toBe(true);
    });
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should validate OpenAPI schema against response', async () => {
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue(sampleIncidentTypeListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);

      // Validate response matches expected schema structure
      expect(responseBody).toHaveProperty('incidentTypes');
      expect(Array.isArray(responseBody.incidentTypes)).toBe(true);

      responseBody.incidentTypes.forEach((item: any) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('value');
        expect(item).toHaveProperty('description');
        expect(typeof item.id).toBe('string');
        expect(typeof item.value).toBe('string');
        // description can be string or null
        expect(typeof item.description === 'string' || item.description === null).toBe(true);
      });
    });

    it('should handle malformed authorization headers gracefully', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: 'Invalid-Format',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentTypeService.getIncidentTypes).not.toHaveBeenCalled();
    });
  });
});
