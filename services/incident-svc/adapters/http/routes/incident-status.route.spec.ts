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
import type { IncidentStatusAttributes } from '@domain/entities';
import { IncidentStatus } from '@domain/entities';
import { transformIncidentStatusToDTO } from '@app/dtos';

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

  const createMockIncidentStatus = (attributes: IncidentStatusAttributes): IncidentStatus => {
    return new IncidentStatus(attributes, {
      id: new UUID(),
      createdBy: user1Id,
      updatedBy: user1Id,
    });
  };

  const sampleIncidentStatusListResponse = [
    createMockIncidentStatus({
      value: 'Active',
      tenantId: tenant1Id,
      active: true,
    }),
    createMockIncidentStatus({
      value: 'Closed',
      tenantId: tenant1Id,
      active: false,
    }),
    createMockIncidentStatus({
      value: 'Pending',
      tenantId: tenant1Id,
      active: true,
    }),
  ];

  const expectedSerializedResponse = sampleIncidentStatusListResponse.map(
    transformIncidentStatusToDTO,
  );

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
      expect(responseBody).toHaveLength(3);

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
      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
        headers: {
          authorization: `Bearer ${generateAuthToken(user1Id, tenant1Id)}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const responseBody = JSON.parse(response.body);
      expect(responseBody).toEqual([]);
      expect(responseBody).toHaveLength(0);

      expect(mockIncidentStatusService.getIncidentStatuses).toHaveBeenCalledWith(
        tenant1Id,
        expect.any(Object),
      );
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

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue([]);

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

      mockIncidentStatusService.getIncidentStatuses.mockResolvedValue([]);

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
  });

  describe('Route security and validation', () => {
    it('should require authentication for all endpoints', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incident-statuses',
      });

      expect(response.statusCode).toBe(401);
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
