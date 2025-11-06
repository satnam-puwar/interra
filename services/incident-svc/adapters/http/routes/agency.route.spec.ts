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
import type { AgencyAttributes } from '@domain/entities';
import { Agency } from '@domain/entities';
import { transformAgencyToDTO } from '@app/dtos';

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

  const createMockAgency = (agencyAttributes: AgencyAttributes, id: UUID): Agency => {
    return new Agency(agencyAttributes, {
      id,
      createdBy: user1Id,
      updatedBy: user1Id,
    });
  };

  const sampleAgencyListResponse = [
    createMockAgency(
      {
        tenantId: tenant1Id,
        name: 'Fire Department',
        description: 'Primary fire response agency',
      },
      new UUID('550e8400-e29b-41d4-a716-446655440002'),
    ),
    createMockAgency(
      {
        tenantId: tenant1Id,
        name: 'Police Department',
        description: 'Law enforcement agency',
      },
      new UUID('550e8400-e29b-41d4-a716-446655440002'),
    ),
    createMockAgency(
      {
        tenantId: tenant1Id,
        name: 'EMS',
      },
      new UUID('550e8400-e29b-41d4-a716-446655440002'),
    ),
  ];

  const expectedSerializedResponse = sampleAgencyListResponse.map(transformAgencyToDTO);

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
      expect(responseBody).toHaveLength(3);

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
      mockAgencyService.getAgencies.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual([]);
      expect(responseBody).toHaveLength(0);

      expect(mockAgencyService.getAgencies).toHaveBeenCalledWith(tenant1Id, expect.any(Object));
    });

    it('should handle agencies with null descriptions', async () => {
      const responseWithNulls = [
        createMockAgency(
          {
            tenantId: tenant1Id,
            name: 'Agency With Description',
            description: 'This has a description',
          },
          new UUID('550e8400-e29b-41d4-a716-446655440005'),
        ),
        createMockAgency(
          {
            tenantId: tenant1Id,
            name: 'Agency Without Description',
          },
          new UUID('550e8400-e29b-41d4-a716-446655440006'),
        ),
      ];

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
      expect(responseBody).toHaveLength(2);
      expect(responseBody[0].attributes.description).toBe('This has a description');
      expect(responseBody[1].attributes.description).toBeUndefined();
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

      mockAgencyService.getAgencies.mockResolvedValue([]);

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

      mockAgencyService.getAgencies.mockResolvedValue([]);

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
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/agencies',
      });

      expect(response.statusCode).toBe(401);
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
