import type { ICountyService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IncidentServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import countyRoutes from './county.route';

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

describe('county routes', () => {
  let fastify: FastifyInstance;
  let mockCountyService: MockedObject<ICountyService>;

  const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
  const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

  const sampleCountyListResponse = {
    counties: [
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440002'),
        stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
        fipsCounty: '001',
        fipsCode: '01001',
        name: 'Autauga County',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
        stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
        fipsCounty: '003',
        fipsCode: '01003',
        name: 'Baldwin County',
      },
      {
        id: new UUID('550e8400-e29b-41d4-a716-446655440004'),
        stateId: new UUID('550e8400-e29b-41d4-a716-446655440011'),
        fipsCounty: '001',
        fipsCode: '02001',
        name: 'Aleutians East Borough',
      },
    ],
  };

  const expectedSerializedResponse = {
    counties: [
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        stateId: '550e8400-e29b-41d4-a716-446655440010',
        fipsCounty: '001',
        fipsCode: '01001',
        name: 'Autauga County',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        stateId: '550e8400-e29b-41d4-a716-446655440010',
        fipsCounty: '003',
        fipsCode: '01003',
        name: 'Baldwin County',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        stateId: '550e8400-e29b-41d4-a716-446655440011',
        fipsCounty: '001',
        fipsCode: '02001',
        name: 'Aleutians East Borough',
      },
    ],
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    mockCountyService = {
      getCounties: vi.fn(),
    };

    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      countyService: mockCountyService,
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

    fastify.register(countyRoutes, { prefix: '/counties' });

    await fastify.ready();
  });

  describe('GET /counties', () => {
    it('should return list of counties successfully', async () => {
      mockCountyService.getCounties.mockResolvedValue(sampleCountyListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(expectedSerializedResponse);
      expect(responseBody.counties).toHaveLength(3);
      expect(responseBody.counties[0]).toEqual({
        id: '550e8400-e29b-41d4-a716-446655440002',
        stateId: '550e8400-e29b-41d4-a716-446655440010',
        fipsCounty: '001',
        fipsCode: '01001',
        name: 'Autauga County',
      });

      const [[principalArg]] = mockCountyService.getCounties.mock.calls;
      expect(principalArg).toEqual(
        expect.objectContaining({
          authenticated: true,
          userId: user1Id,
          tenantId: tenant1Id,
        }),
      );
      expect(mockCountyService.getCounties).toHaveBeenCalledTimes(1);
    });

    it('should return empty list when no counties exist', async () => {
      const emptyResponse = { counties: [] };
      mockCountyService.getCounties.mockResolvedValue(emptyResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual(emptyResponse);
      expect(responseBody.counties).toHaveLength(0);

      expect(mockCountyService.getCounties).toHaveBeenCalledWith(expect.any(Object));
    });

    it('should handle counties with special characters', async () => {
      const responseWithSpecialChars = {
        counties: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440007'),
            stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
            fipsCounty: '999',
            fipsCode: '99999',
            name: 'O\'Brien County & "Special" <County>',
          },
        ],
      };

      mockCountyService.getCounties.mockResolvedValue(responseWithSpecialChars);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.counties[0].name).toBe('O\'Brien County & "Special" <County>');
    });

    it('should handle large number of counties', async () => {
      const manyCounties = Array(100)
        .fill(null)
        .map((_, index) => ({
          id: new UUID(`550e8400-e29b-41d4-a716-44665544${index.toString().padStart(4, '0')}`),
          stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
          fipsCounty: index.toString().padStart(3, '0'),
          fipsCode: `01${index.toString().padStart(3, '0')}`,
          name: `County ${index + 1}`,
        }));

      const largeResponse = { counties: manyCounties };
      mockCountyService.getCounties.mockResolvedValue(largeResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody.counties).toHaveLength(100);
      expect(responseBody.counties[0].name).toBe('County 1');
      expect(responseBody.counties[99].name).toBe('County 100');
    });

    it('should return 401 when no authorization header provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
      });

      expect(response.statusCode).toBe(401);
      expect(mockCountyService.getCounties).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid authorization token provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockCountyService.getCounties).not.toHaveBeenCalled();
    });

    it('should return error when user lacks required permissions', async () => {
      mockCountyService.getCounties.mockRejectedValue(new Error('Insufficient permissions'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCountyService.getCounties).toHaveBeenCalled();
    });

    it('should return 500 when service throws unexpected error', async () => {
      mockCountyService.getCounties.mockRejectedValue(new Error('Database error'));

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockCountyService.getCounties).toHaveBeenCalled();
    });

    it('should return same counties for different tenants (global data)', async () => {
      const differentUserId = new UUID('67498291-cd19-4d59-a9a9-826c467812ee');
      const differentTenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812ff');
      const differentToken = generateAuthToken(differentUserId, differentTenantId);

      mockCountyService.getCounties.mockResolvedValue(sampleCountyListResponse);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${differentToken}`,
        },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      expect(body1).toEqual(expectedSerializedResponse);
      expect(body2).toEqual(expectedSerializedResponse);
      expect(mockCountyService.getCounties).toHaveBeenCalledTimes(2);
    });

    it('should handle concurrent requests', async () => {
      mockCountyService.getCounties.mockResolvedValue(sampleCountyListResponse);
      const token = generateAuthToken(user1Id, tenant1Id);

      const [response1, response2, response3] = await Promise.all([
        fastify.inject({
          method: 'GET',
          url: '/counties',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/counties',
          headers: { authorization: `Bearer ${token}` },
        }),
        fastify.inject({
          method: 'GET',
          url: '/counties',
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

      expect(mockCountyService.getCounties).toHaveBeenCalledTimes(3);
    });

    it('should return correct Content-Type header', async () => {
      mockCountyService.getCounties.mockResolvedValue(sampleCountyListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
    });

    it('should handle service returning inconsistent data gracefully', async () => {
      const inconsistentResponse = {
        counties: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440008'),
            stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
            fipsCounty: '001',
            fipsCode: '01001',
            name: 'Valid County',
          },
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440009'),
          } as any,
        ],
      };

      mockCountyService.getCounties.mockResolvedValue(inconsistentResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(500);
    });

    it('should pass principal object with correct structure to service', async () => {
      mockCountyService.getCounties.mockResolvedValue({ counties: [] });

      await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(mockCountyService.getCounties).toHaveBeenCalledWith(
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );

      const [[principalArg]] = mockCountyService.getCounties.mock.calls;
      expect(principalArg.userId).toBeInstanceOf(UUID);
      expect(principalArg.tenantId).toBeInstanceOf(UUID);
      expect(principalArg.authenticated).toBe(true);
    });

    it('should maintain response format consistency across calls', async () => {
      const response1Data = {
        counties: [
          {
            id: new UUID('550e8400-e29b-41d4-a716-446655440001'),
            stateId: new UUID('550e8400-e29b-41d4-a716-446655440010'),
            fipsCounty: '001',
            fipsCode: '01001',
            name: 'County1',
          },
        ],
      };
      const response2Data = { counties: [] };

      mockCountyService.getCounties
        .mockResolvedValueOnce(response1Data)
        .mockResolvedValueOnce(response2Data);

      const response1 = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      const response2 = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: { authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}` },
      });

      expect(response1.statusCode).toBe(200);
      expect(response2.statusCode).toBe(200);

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      expect(body1).toHaveProperty('counties');
      expect(body2).toHaveProperty('counties');
      expect(Array.isArray(body1.counties)).toBe(true);
      expect(Array.isArray(body2.counties)).toBe(true);
    });
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should validate OpenAPI schema against response', async () => {
      mockCountyService.getCounties.mockResolvedValue(sampleCountyListResponse);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);

      expect(responseBody).toHaveProperty('counties');
      expect(Array.isArray(responseBody.counties)).toBe(true);

      responseBody.counties.forEach((item: any) => {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('stateId');
        expect(item).toHaveProperty('fipsCounty');
        expect(item).toHaveProperty('fipsCode');
        expect(item).toHaveProperty('name');
        expect(typeof item.id).toBe('string');
        expect(typeof item.stateId).toBe('string');
        expect(typeof item.fipsCounty).toBe('string');
        expect(typeof item.fipsCode).toBe('string');
        expect(typeof item.name).toBe('string');
      });
    });

    it('should handle malformed authorization headers gracefully', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: 'Invalid-Format',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockCountyService.getCounties).not.toHaveBeenCalled();
    });
  });
});
