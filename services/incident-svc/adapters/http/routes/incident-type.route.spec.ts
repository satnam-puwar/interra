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
import type { IncidentTypeAttributes } from '@domain/entities';
import { IncidentType } from '@domain/entities';
import { transformIncidentTypeToDTO } from '@app/dtos';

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

  const createMockIncidentType = (attributes: IncidentTypeAttributes): IncidentType => {
    return new IncidentType(attributes, {
      id: new UUID(),
      createdBy: user1Id,
      updatedBy: user1Id,
    });
  };

  const sampleIncidentTypeListResponse = [
    createMockIncidentType({
      value: 'Fire',
      tenantId: tenant1Id,
      active: true,
      description: 'Wildfire incident',
    }),
    createMockIncidentType({
      value: 'Flood',
      tenantId: tenant1Id,
      active: true,
      description: 'Flooding incident',
    }),
    createMockIncidentType({
      value: 'Earthquake',
      tenantId: tenant1Id,
      active: true,
    }),
  ];

  const expectedSerializedResponse = sampleIncidentTypeListResponse.map(transformIncidentTypeToDTO);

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
      expect(responseBody).toHaveLength(3);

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
      mockIncidentTypeService.getIncidentTypes.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual([]);
      expect(responseBody).toHaveLength(0);

      expect(mockIncidentTypeService.getIncidentTypes).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
    });

    it('should handle incident types with null descriptions', async () => {
      const responseWithNulls = [
        createMockIncidentType({
          value: 'Type With Description',
          tenantId: tenant1Id,
          active: true,
          description: 'This has a description',
        }),
        createMockIncidentType({
          value: 'Type Without Description',
          tenantId: tenant1Id,
          active: true,
        }),
      ];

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
      expect(responseBody).toHaveLength(2);
      expect(responseBody[0].attributes.description).toBe('This has a description');
      expect(responseBody[1].attributes.description).toBeUndefined();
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

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue([]);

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

      mockIncidentTypeService.getIncidentTypes.mockResolvedValue([]);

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
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-types',
      });

      expect(response.statusCode).toBe(401);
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
