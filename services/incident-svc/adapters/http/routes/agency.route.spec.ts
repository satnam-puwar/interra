import type { IAgencyService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import agencyRoutes from './agency.route';

const jwtSecret = 'test-secret-key-for-testing-purposes-only';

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

describe('agency routes', () => {
  let fastify: FastifyInstance;
  let mockAgencyService: MockedObject<IAgencyService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleAgencyListResponse = {
    agencies: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        name: 'Fire Department',
        description: 'Primary fire response agency',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        name: 'Police Department',
        description: 'Law enforcement agency',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        name: 'EMS',
        description: null,
      },
    ],
  };

  const expectedSerializedResponse = {
    agencies: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        name: 'Fire Department',
        description: 'Primary fire response agency',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        name: 'Police Department',
        description: 'Law enforcement agency',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        name: 'EMS',
        description: null,
      },
    ],
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockAgencyService = {
      getAgencies: vi.fn(),
    };

    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      agencyService: mockAgencyService,
    };

    fastify = buildFastifyTestServer();

    fastify.register(fastifyAuthn, {
      ignoreRoute: (request: any) => {
        return request.url.startsWith('/docs');
      },
      validateToken: () => true,
    });

    fastify.register(fastifyAuthz, {
      authorizationService: mockAuthorizationService,
    });

    fastify.decorate('diContainer', mockDiContainer as IncidentServiceDIContainer);

    fastify.register(agencyRoutes, { prefix: '/agencies' });

    await fastify.ready();
  });

  describe('GET /agencies', () => {
    it('should return list of agencies successfully', async () => {
      mockAgencyService.getAgencies.mockResolvedValue(sampleAgencyListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.agencies).toHaveLength(3);
      expect(responseBody.agencies[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        name: 'Fire Department',
        description: 'Primary fire response agency',
      });

      const [[tenantIdArg, principalArg]] = mockAgencyService.getAgencies.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockAgencyService.getAgencies).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no agencies exist', async () => {
      const emptyResponse = { agencies: [] };
      mockAgencyService.getAgencies.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.agencies).toHaveLength(0);

      expect(mockAgencyService.getAgencies).toHaveBeenCalledWith(tenant1Id, expect.any(Object));
    });

    it('should handle agencies with null descriptions', async () => {
      const responseWithNulls = {
        agencies: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440005'),
            name: 'Agency With Description',
            description: 'This has a description',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440006'),
            name: 'Agency Without Description',
            description: null,
          },
        ],
      };

      mockAgencyService.getAgencies.mockResolvedValue(responseWithNulls);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.agencies).toHaveLength(2);
      expect(responseBody.agencies[0].description).toBe('This has a description');
      expect(responseBody.agencies[1].description).toBeNull();
    });

    it('should handle agencies with special characters', async () => {
      const responseWithSpecialChars = {
        agencies: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            name: 'Agency with "quotes" & <tags>',
            description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          },
        ],
      };

      mockAgencyService.getAgencies.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.agencies[0].name).toBe('Agency with "quotes" & <tags>');
      expect(responseBody.agencies[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of agencies', async () => {
      const manyAgencies = Array(50)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          name: `Agency ${index + 1}`,
          description: `Description ${index + 1}`,
        }));

      const largeResponse = { agencies: manyAgencies };
      mockAgencyService.getAgencies.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.agencies).toHaveLength(50);
      expect(responseBody.agencies[0].name).toBe('Agency 1');
      expect(responseBody.agencies[49].name).toBe('Agency 50');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
      });

      expect(response.statusCode).toBe(401);
      expect(mockAgencyService.getAgencies).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockAgencyService.getAgencies).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockAgencyService.getAgencies.mockRejectedValue(new Error('Insufficient permissions'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockAgencyService.getAgencies).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockAgencyService.getAgencies.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockAgencyService.getAgencies).toHaveBeenCalled();
    });

    it('should use correct tenant ID from authenticated user', async () => {
      const differentUserId = new UUID('67498291-cd19-4d59-a9a9-826c467812ee');
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(differentUserId, differentTenantId);

      mockAgencyService.getAgencies.mockResolvedValue({ agencies: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${differentToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockAgencyService.getAgencies).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          tenantId: differentTenantId,
        }),
      );
    });

    it('should use the x-tenant-id header for tenant ID from authenticated user', async () => {
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const token = generateAuthToken(user1Id, tenant1Id);

      mockAgencyService.getAgencies.mockResolvedValue({ agencies: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': differentTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockAgencyService.getAgencies).toHaveBeenCalledWith(
        differentTenantId,
        expect.objectContaining({
          tenantId: tenant1Id,
        }),
      );
    });

    it('should handle concurrent requests', async () => {
      mockAgencyService.getAgencies.mockResolvedValue(sampleAgencyListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const [response1, response2, response3] = await Promise.all([
        fastify.inject({
          method: 'GET',
          url: '/agencies',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/agencies',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/agencies',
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

      expect(mockAgencyService.getAgencies).toHaveBeenCalledTimes(3);
    });

    it('should return correct Content-Type header', async () => {
      mockAgencyService.getAgencies.mockResolvedValue(sampleAgencyListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
    });

    it('should handle service returning inconsistent data gracefully', async () => {
      const inconsistentResponse = {
        agencies: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            name: 'Valid Agency',
            description: 'Valid description',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440009'),
          } as any,
        ],
      };

      mockAgencyService.getAgencies.mockResolvedValue(inconsistentResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
    });

    it('should pass principal object with correct structure to service', async () => {
      mockAgencyService.getAgencies.mockResolvedValue({ agencies: [] });

      await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockAgencyService.getAgencies).toHaveBeenCalledWith(
        tenant1Id,
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );

      const [[tenantIdArg, principalArg]] = mockAgencyService.getAgencies.mock.calls;
      expect(tenantIdArg).toEqual(tenant1Id);
      expect(principalArg.userId).toBeInstanceOf(UUID);
      expect(principalArg.tenantId).toBeInstanceOf(UUID);
      expect(principalArg.authenticated).toBe(true);
    });

    it('should handle empty string response from service', async () => {
      mockAgencyService.getAgencies.mockResolvedValue({ agencies: [] });

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const responseBody = JSON.parse(response.body);
      expect(responseBody.agencies).toEqual([]);
    });

    it('should maintain response format consistency across calls', async () => {
      const response1Data = {
        agencies: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440001'),
            name: 'Agency1',
            description: 'Desc1',
          },
        ],
      };
      const response2Data = { agencies: [] };

      mockAgencyService.getAgencies
        .mockResolvedValueOnce(response1Data)
        .mockResolvedValueOnce(response2Data);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      expect(body1).toHaveProperty('agencies');
      expect(body2).toHaveProperty('agencies');
      expect(Array.isArray(body1.agencies)).toBe(true);
      expect(Array.isArray(body2.agencies)).toBe(true);
    });
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should validate OpenAPI schema against response', async () => {
      mockAgencyService.getAgencies.mockResolvedValue(sampleAgencyListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);

      expect(responseBody).toHaveProperty('agencies');
      expect(Array.isArray(responseBody.agencies)).toBe(true);

      responseBody.agencies.forEach((item: any) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('name');
        expect(item).toHaveProperty('description');
        expect(typeof item.id).toBe('string');
        expect(typeof item.name).toBe('string');
        expect(typeof item.description === 'string' || item.description === null).toBe(true);
      });
    });

    it('should handle malformed authorization headers gracefully', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: 'Invalid-Format',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockAgencyService.getAgencies).not.toHaveBeenCalled();
    });
  });
});
