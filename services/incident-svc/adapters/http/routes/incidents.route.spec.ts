import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Incident } from '@domain/entities';
import type { IIncidentService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { buildFastifyTestServer } from '../tests/server-factory';
import type { IncidentServiceDIContainer } from '../../../di';
import incidentRoutes from './incidents.route';
import jwt from 'jsonwebtoken';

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

describe('Incident Routes', () => {
  let fastify: FastifyInstance;
  let mockIncidentService: IIncidentService;

  const testTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const testUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');
  const testIncidentTypeId = new UUID('550e8400-e29b-41d4-a716-446655440003');
  const testIncidentStatusId = new UUID('550e8400-e29b-41d4-a716-446655440004');

  beforeEach(async () => {
    // Set JWT_SECRET for tests
    process.env.JWT_SECRET = jwtSecret;

    const mockAuthorizationService: IAuthorizationService = {
      can: vi.fn().mockResolvedValue(true),
      enforceOrThrow: vi.fn().mockResolvedValue(undefined),
    };

    // Mock the incident service
    mockIncidentService = {
      createIncident: vi.fn(),
    };

    // Mock the complete DI container
    const mockDiContainer: Partial<IncidentServiceDIContainer> = {
      authorizationService: mockAuthorizationService,
      incidentService: mockIncidentService,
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
    fastify.register(incidentRoutes, { prefix: '/incidents' });

    await fastify.ready();
  });

  describe('POST /incidents', () => {
    it('should create an incident with required fields only', async () => {
      const requestBody = {
        name: 'Wildfire at Pine Forest',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const mockCreatedIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: requestBody.name,
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: requestBody.state,
          startedAt: new Date(requestBody.startedAt),
        },
        testUserId,
        testUserId,
      );

      vi.mocked(mockIncidentService.createIncident).mockResolvedValue(mockCreatedIncident);

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(201);
      expect(response.json()).toHaveProperty('id');
      expect(response.json().attributes.name).toBe('Wildfire at Pine Forest');
      expect(mockIncidentService.createIncident).toHaveBeenCalledTimes(1);
    });

    it('should create incident with all optional fields', async () => {
      const requestBody = {
        name: 'Complex Incident',
        description: 'Detailed description',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentSubTypeId: new UUID().attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        counties: ['06001', '06013'],
        startedAt: '2025-10-13T10:30:00Z',
        endedAt: '2025-10-13T12:30:00Z',
        workspaceId: new UUID().attributes.value,
        incidentCommandTeam: new UUID().attributes.value,
        adminUnits: ['Unit-A', 'Unit-B'],
        locationDescription: 'North side of Pine Forest',
        isPublic: true,
        hasAttachments: false,
        parentIncidentId: new UUID().attributes.value,
        hyperlinks: [{ url: 'https://example.com' }],
      };

      const mockCreatedIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: requestBody.name,
          description: requestBody.description,
          incidentTypeId: new UUID(requestBody.incidentTypeId),
          incidentStatus: new UUID(requestBody.incidentStatus),
          state: requestBody.state,
          startedAt: new Date(requestBody.startedAt),
        },
        testUserId,
        testUserId,
      );

      vi.mocked(mockIncidentService.createIncident).mockResolvedValue(mockCreatedIncident);

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(201);
      expect(response.json().attributes.name).toBe('Complex Incident');
      expect(mockIncidentService.createIncident).toHaveBeenCalledTimes(1);
    });

    it('should return 400 when name is missing', async () => {
      const requestBody = {
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should return 400 when incidentTypeId is missing', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should return 400 when incidentStatus is missing', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should return 400 when state is missing', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should return 400 when startedAt is missing', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should return 400 when name is empty string', async () => {
      const requestBody = {
        name: '',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 when incidentTypeId is not a valid UUID', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: 'invalid-uuid',
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 when startedAt is not a valid date', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: 'invalid-date',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 401 when no authorization header is provided', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentService.createIncident).not.toHaveBeenCalled();
    });

    it('should use tenant from JWT when tenant ID header is missing', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      const mockCreatedIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: requestBody.name,
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: requestBody.state,
          startedAt: new Date(requestBody.startedAt),
        },
        testUserId,
        testUserId,
      );

      vi.mocked(mockIncidentService.createIncident).mockResolvedValue(mockCreatedIncident);

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
        },
        payload: requestBody,
      });

      // Tenant resolution middleware falls back to JWT tenant when header is missing
      expect(response.statusCode).toBe(201);
      expect(mockIncidentService.createIncident).toHaveBeenCalled();
    });

    it('should handle service errors appropriately', async () => {
      const requestBody = {
        name: 'Test Incident',
        incidentTypeId: testIncidentTypeId.attributes.value,
        incidentStatus: testIncidentStatusId.attributes.value,
        state: '06',
        startedAt: '2025-10-13T10:30:00Z',
      };

      vi.mocked(mockIncidentService.createIncident).mockRejectedValue(
        new Error('Internal server error'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
        payload: requestBody,
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
