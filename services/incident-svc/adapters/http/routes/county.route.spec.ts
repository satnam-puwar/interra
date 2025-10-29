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
import type { CountyAttributes } from '@domain/entities';
import { County } from '@domain/entities';
import { transformCountyToDTO } from '@app/dtos/county.dto';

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

  const createMockCounty = (attributes: CountyAttributes): County =>
    new County(new UUID(), attributes);

  const sampleCountyListResponse = [
    createMockCounty({
      stateId: new UUID(),
      fipsCounty: '001',
      fipsCode: '01001',
      name: 'Autauga County',
    }),
    createMockCounty({
      stateId: new UUID(),
      fipsCounty: '003',
      fipsCode: '01003',
      name: 'Baldwin County',
    }),
    createMockCounty({
      stateId: new UUID(),
      fipsCounty: '001',
      fipsCode: '02001',
      name: 'Aleutians East Borough',
    }),
  ];

  const expectedSerializedResponse = sampleCountyListResponse.map(transformCountyToDTO);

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
      expect(responseBody).toHaveLength(3);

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
      mockCountyService.getCounties.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual([]);
      expect(responseBody).toHaveLength(0);

      expect(mockCountyService.getCounties).toHaveBeenCalledWith(expect.any(Object));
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
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/counties',
      });

      expect(response.statusCode).toBe(401);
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
