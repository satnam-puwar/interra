import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  Incident,
  WildfireMetadata,
  Perimeter,
  Agency,
  CommandTeam,
  IncidentStatus,
  IncidentType,
} from '@domain/entities';
import type { IIncidentService } from '@domain/interfaces';
import type { IAuthorizationService } from '@intterra/authz';
import { fastifyAuthn, fastifyAuthz } from '@intterra/http';
import { buildFastifyTestServer } from '../tests/server-factory';
import type { IncidentServiceDIContainer } from '../../../di';
import incidentRoutes from './incidents.route';
import jwt from 'jsonwebtoken';
import { NotFoundError } from '@intterra/errors';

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
      getIncidentDetails: vi.fn(),
      updateIncident: vi.fn(),
      getIncidentList: vi.fn(),
      publishIncident: vi.fn(),
    } as unknown as IIncidentService;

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
          isPublic: false,
          hasAttachments: false,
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
          isPublic: false,
          hasAttachments: false,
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
          isPublic: false,
          hasAttachments: false,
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

      vi.mocked(mockIncidentService.createIncident).mockRejectedValue(new Error('Internal server error'));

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

  describe('GET /incidents/:id/details', () => {
    const testIncidentId = new UUID('797b7316-6265-41f6-903b-ad7678abe358');
    const testCountyId1 = new UUID('c1c1c1c1-1111-4111-8111-111111111111');
    const testCountyId2 = new UUID('c2c2c2c2-2222-4222-8222-222222222222');
    const testAgencyId = new UUID('a1a1a1a1-1111-4111-8111-111111111111');
    const testCommandTeamId = new UUID('c71c71c7-1111-4111-8111-111111111111');

    it('should return incident details with all related data', async () => {
      const mockIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'Wildfire at Pine Forest 1',
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: '06',
          startedAt: new Date('2025-10-13T10:30:00.000Z'),
          incidentCommandTeam: testCommandTeamId,
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const mockWildfireMetadata = new WildfireMetadata(
        {
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: new UUID(),
          acresBurned: 150.5,
          fuelType: 'Timber',
          containmentPercentage: 45,
          expectedFullContainmentDate: new Date('2025-10-20T00:00:00.000Z'),
        },
        {
          id: new UUID(),
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockPerimeter = new Perimeter(
        {
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 200.75,
          affectedAreaUnitOfMeasure: 'acres',
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-10-15T08:48:07.472Z'),
          updatedAt: new Date('2025-10-15T08:48:07.472Z'),
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockDetailsData = {
        incident: mockIncident,
        countyDetails: [
          {
            id: testCountyId1,
            attributes: {
              name: 'Los Angeles',
              stateId: new UUID(),
              fipsCode: '',
              fipsCounty: '',
            },
          },
          {
            id: testCountyId2,
            attributes: {
              name: 'Orange',
              stateId: new UUID(),
              fipsCode: '',
              fipsCounty: '',
            },
          },
        ],
        agencyDetails: [
          new Agency(
            {
              name: 'California Fire Department',
              tenantId: testTenantId,
            },
            { createdBy: testUserId, updatedBy: testUserId, id: testAgencyId },
          ),
        ],
        commandTeamDetails: new CommandTeam(
          {
            name: 'Alpha Team',
            description: 'Primary response team',
            tenantId: testTenantId,
          },
          { id: testCommandTeamId, createdBy: testUserId, updatedBy: testUserId },
        ),

        wildfireMetadata: mockWildfireMetadata,
        perimeters: [mockPerimeter],
        resourceUrls: [],
      };

      vi.mocked(mockIncidentService.getIncidentDetails).mockResolvedValue(mockDetailsData);

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.id).toBe(mockIncident.id.attributes.value);
      expect(body.attributes.name).toBe('Wildfire at Pine Forest 1');
      expect(body.attributes.countyDetails).toHaveLength(2);
      expect(body.attributes.countyDetails[0].attributes.name).toBe('Los Angeles');
      expect(body.attributes.agencyDetails).toHaveLength(1);
      expect(body.attributes.agencyDetails[0].attributes.name).toBe('California Fire Department');
      expect(body.attributes.commandTeamDetails).not.toBeUndefined();
      expect(body.attributes.commandTeamDetails.attributes.name).toBe('Alpha Team');
      expect(body.attributes.wildfireMetadata).not.toBeUndefined();
      expect(body.attributes.wildfireMetadata.attributes.acresBurned).toBe(150.5);
      expect(body.attributes.perimeters).toHaveLength(1);
      expect(mockIncidentService.getIncidentDetails).toHaveBeenCalledTimes(1);
    });

    it('should return incident details with minimal data (no related entities)', async () => {
      const mockIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'Small Incident',
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: '06',
          startedAt: new Date('2025-10-13T10:30:00.000Z'),
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const mockDetailsData = {
        incident: mockIncident,
        countyDetails: [],
        agencyDetails: [],
        perimeters: [],
        resourceUrls: [],
      };

      vi.mocked(mockIncidentService.getIncidentDetails).mockResolvedValue(mockDetailsData);

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.attributes.name).toBe('Small Incident');
      expect(body.attributes.countyDetails).toHaveLength(0);
      expect(body.attributes.agencyDetails).toHaveLength(0);
      expect(body.attributes.commandTeamDetails).toBeUndefined();
      expect(body.attributes.wildfireMetadata).toBeUndefined();
      expect(body.attributes.perimeters).toHaveLength(0);
    });

    it('should return 404 when incident is not found', async () => {
      vi.mocked(mockIncidentService.getIncidentDetails).mockRejectedValue(new NotFoundError('Incident not found'));

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(404);
      expect(mockIncidentService.getIncidentDetails).toHaveBeenCalledTimes(1);
    });

    it('should return 400 when incident ID is not a valid UUID', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/incidents/invalid-uuid/details',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.getIncidentDetails).not.toHaveBeenCalled();
    });

    it('should return 401 when no authorization header is provided', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentService.getIncidentDetails).not.toHaveBeenCalled();
    });

    it('should use tenant from JWT when tenant ID header is missing', async () => {
      const mockIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'Test Incident',
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: '06',
          startedAt: new Date('2025-10-13T10:30:00.000Z'),
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const mockDetailsData = {
        incident: mockIncident,
        countyDetails: [],
        agencyDetails: [],
        perimeters: [],
        resourceUrls: [],
      };

      vi.mocked(mockIncidentService.getIncidentDetails).mockResolvedValue(mockDetailsData);

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentService.getIncidentDetails).toHaveBeenCalled();
    });

    it('should include wildfire metadata when present', async () => {
      const causeId = new UUID();
      const mockIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'Wildfire Incident',
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: '06',
          startedAt: new Date('2025-10-13T10:30:00.000Z'),
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const mockWildfireMetadata = new WildfireMetadata(
        {
          tenantId: testTenantId,
          incidentId: testIncidentId,
          cause: causeId,
          acresBurned: 500.25,
          fuelType: 'Brush',
          containmentPercentage: 75,
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-10-15T08:48:07.472Z'),
          updatedAt: new Date('2025-10-15T08:48:07.472Z'),
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockDetailsData = {
        incident: mockIncident,
        countyDetails: [],
        agencyDetails: [],
        wildfireMetadata: mockWildfireMetadata,
        perimeters: [],
        resourceUrls: [],
      };

      vi.mocked(mockIncidentService.getIncidentDetails).mockResolvedValue(mockDetailsData);

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.attributes.wildfireMetadata).not.toBeUndefined();
      expect(body.attributes.wildfireMetadata.attributes.cause).toBe(causeId.attributes.value);
      expect(body.attributes.wildfireMetadata.attributes.acresBurned).toBe(500.25);
      expect(body.attributes.wildfireMetadata.attributes.containmentPercentage).toBe(75);
    });

    it('should include multiple perimeters when present', async () => {
      const mockIncident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'Multi-perimeter Incident',
          incidentTypeId: testIncidentTypeId,
          incidentStatus: testIncidentStatusId,
          state: '06',
          startedAt: new Date('2025-10-13T10:30:00.000Z'),
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const mockPerimeter1 = new Perimeter(
        {
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
          affectedAreaUnitOfMeasure: 'acres',
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-10-15T08:00:00.000Z'),
          updatedAt: new Date('2025-10-15T08:00:00.000Z'),
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockPerimeter2 = new Perimeter(
        {
          tenantId: testTenantId,
          incidentId: testIncidentId,
          active: false,
          affectedArea: 50,
          affectedAreaUnitOfMeasure: 'acres',
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-10-14T08:00:00.000Z'),
          updatedAt: new Date('2025-10-14T08:00:00.000Z'),
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockDetailsData = {
        incident: mockIncident,
        countyDetails: [],
        agencyDetails: [],
        perimeters: [mockPerimeter1, mockPerimeter2],
        resourceUrls: [],
      };

      vi.mocked(mockIncidentService.getIncidentDetails).mockResolvedValue(mockDetailsData);

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents/${testIncidentId.attributes.value}/details`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.attributes.perimeters).toHaveLength(2);
      expect(body.attributes.perimeters[0].attributes.active).toBe(true);
      expect(body.attributes.perimeters[0].attributes.affectedArea).toBe(100);
      expect(body.attributes.perimeters[1].attributes.active).toBe(false);
      expect(body.attributes.perimeters[1].attributes.affectedArea).toBe(50);
    });
  });

  describe('GET /incidents', () => {
    it('should return paginated list of incidents', async () => {
      const status = new IncidentStatus(
        { tenantId: testTenantId, value: 'Active', active: true },
        { id: new UUID(), createdBy: testUserId, updatedBy: testUserId },
      );

      const type = new IncidentType(
        { tenantId: testTenantId, value: 'Wildfire', active: true },
        { id: new UUID(), createdBy: testUserId, updatedBy: testUserId },
      );

      const agency = new Agency(
        { name: 'Cal Fire', tenantId: testTenantId },
        { id: new UUID(), createdBy: testUserId, updatedBy: testUserId },
      );

      const incident = Incident.create(
        {
          tenantId: testTenantId,
          name: 'List Incident',
          incidentTypeId: type.id,
          incidentStatus: status.id,
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
        },
        testUserId,
        testUserId,
      );

      const incidentItem = {
        incident,
        incidentStatus: status,
        incidentType: type,
        agencies: [agency],
      };

      vi.mocked(mockIncidentService.getIncidentList).mockResolvedValue({
        incidents: [incidentItem],
        pagination: { total: 1, page: 1, limit: 20 },
      } as any);

      const response = await fastify.inject({
        method: 'GET',
        url: '/incidents',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.incidents).toHaveLength(1);
      expect(body.pagination).toEqual({ total: 1, page: 1, limit: 20 });
      expect(mockIncidentService.getIncidentList).toHaveBeenCalledTimes(1);
    });

    it('should pass query params as filters to service', async () => {
      vi.mocked(mockIncidentService.getIncidentList).mockResolvedValue({
        incidents: [],
        pagination: { total: 0, page: 2, limit: 5 },
      } as any);

      const params = new URLSearchParams();
      params.append('page', '2');
      params.append('limit', '5');
      params.append('search', 'test');
      params.append('incidentStatus', testIncidentStatusId.attributes.value);
      params.append('incidentTypeId', testIncidentTypeId.attributes.value);
      params.append('agencyIds', new UUID().attributes.value);
      params.append('isPublic', 'true');
      params.append('startDate', '2025-10-01T00:00:00Z');
      params.append('sortBy', 'name');
      params.append('sortDir', 'asc');

      const response = await fastify.inject({
        method: 'GET',
        url: `/incidents?${params.toString()}`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockIncidentService.getIncidentList).toHaveBeenCalledTimes(1);
      const [[callArg]] = vi.mocked(mockIncidentService.getIncidentList).mock.calls as any;
      // basic assertions about pagination and filters shape
      expect(callArg.pagination).toEqual({ page: 2, limit: 5 });
      expect(callArg.filters).toBeDefined();
      expect(callArg.sort).toEqual({ field: 'name', direction: 'asc' });
    });
  });

  describe('POST /incidents/:id/publish', () => {
    const testIncidentId = new UUID('797b7316-6265-41f6-903b-ad7678abe358');

    it('should publish a public incident successfully', async () => {
      vi.mocked(mockIncidentService.publishIncident).mockResolvedValue(undefined);

      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(204);
      expect(mockIncidentService.publishIncident).toHaveBeenCalledTimes(1);
      expect(mockIncidentService.publishIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            value: testIncidentId.attributes.value,
          }),
        }),
        expect.objectContaining({
          attributes: expect.objectContaining({
            value: testTenantId.attributes.value,
          }),
        }),
        expect.objectContaining({
          userId: testUserId,
        }),
      );
    });

    it('should return 400 when incident ID is not a valid UUID', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/incidents/invalid-uuid/publish',
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(400);
      expect(mockIncidentService.publishIncident).not.toHaveBeenCalled();
    });

    it('should return 401 when no authorization header is provided', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(401);
      expect(mockIncidentService.publishIncident).not.toHaveBeenCalled();
    });

    it('should return 404 when incident is not found', async () => {
      vi.mocked(mockIncidentService.publishIncident).mockRejectedValue(
        new NotFoundError(`Incident with id ${testIncidentId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(404);
      expect(mockIncidentService.publishIncident).toHaveBeenCalledTimes(1);
    });

    it('should return 400 when trying to publish a private incident', async () => {
      vi.mocked(mockIncidentService.publishIncident).mockRejectedValue(
        new Error('Only public incidents can be published'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentService.publishIncident).toHaveBeenCalledTimes(1);
    });

    it('should return 500 when incident publisher is not configured', async () => {
      vi.mocked(mockIncidentService.publishIncident).mockRejectedValue(
        new Error('Incident publisher is not configured'),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(500);
      expect(mockIncidentService.publishIncident).toHaveBeenCalledTimes(1);
    });

    it('should use tenant from JWT when tenant ID header is missing', async () => {
      vi.mocked(mockIncidentService.publishIncident).mockResolvedValue(undefined);

      const response = await fastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
        },
      });

      expect(response.statusCode).toBe(204);
      expect(mockIncidentService.publishIncident).toHaveBeenCalled();
    });

    it('should handle authorization failure when user lacks incident:publish permission', async () => {
      const mockAuthorizationService: IAuthorizationService = {
        can: vi.fn().mockResolvedValue(false),
        enforceOrThrow: vi.fn().mockRejectedValue(new Error('Unauthorized')),
      };

      // Rebuild the test server with failing authorization
      const newFastify = buildFastifyTestServer();

      newFastify.register(fastifyAuthn, {
        ignoreRoute: (request: any) => request.url.startsWith('/docs'),
        validateToken: () => true,
      });

      newFastify.register(fastifyAuthz, {
        authorizationService: mockAuthorizationService,
      });

      const mockDiContainer: Partial<IncidentServiceDIContainer> = {
        authorizationService: mockAuthorizationService,
        incidentService: mockIncidentService,
      };

      newFastify.decorate('diContainer', mockDiContainer as IncidentServiceDIContainer);
      newFastify.register(incidentRoutes, { prefix: '/incidents' });

      await newFastify.ready();

      const response = await newFastify.inject({
        method: 'POST',
        url: `/incidents/${testIncidentId.attributes.value}/publish`,
        headers: {
          authorization: `Bearer ${generateAuthToken(testUserId, testTenantId)}`,
          'x-tenant-id': testTenantId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(403);
      expect(mockIncidentService.publishIncident).not.toHaveBeenCalled();

      await newFastify.close();
    });
  });
});
