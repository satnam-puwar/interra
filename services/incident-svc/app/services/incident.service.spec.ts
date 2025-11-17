import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { IncidentService } from './incident.service';
import { Incident, WildfireMetadata, Perimeter, CommandTeam, County, Agency } from '@domain/entities';
import type { IncidentAttributes } from '@domain/entities/incident';
import type {
  IIncidentRepository,
  ICountyRepository,
  IAgencyRepository,
  ICommandTeamRepository,
  IPerimeterRepository,
  IWildfireMetadataRepository,
  IResourceUrlRepository,
  IIncidentStatusRepository,
  IIncidentTypeRepository,
  IIncidentPublisher,
} from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';

function createMockIncident(
  overrides: Partial<IncidentAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }> = {},
): Incident {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const incidentId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();
  const incidentTypeId = attributeOverrides.incidentTypeId ?? new UUID();
  const incidentStatus = attributeOverrides.incidentStatus ?? new UUID();

  const attributes: IncidentAttributes = {
    tenantId,
    name: 'Test Incident',
    incidentTypeId,
    incidentStatus,
    state: '06',
    startedAt: new Date('2025-10-13T10:00:00.000Z'),
    isPublic: false,
    hasAttachments: false,
    ...attributeOverrides,
  };

  return new Incident(attributes, {
    id: incidentId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

function mockIncidentRepo(): MockedObject<IIncidentRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getIncidentList: vi.fn(),
    replaceIncidentCounties: vi.fn(),
    replaceIncidentAgencies: vi.fn(),
  };
}

function mockIncidentStatusRepo(): MockedObject<IIncidentStatusRepository> {
  return {
    getByTenantId: vi.fn(),
    getById: vi.fn(),
  };
}

function mockIncidentTypeRepo(): MockedObject<IIncidentTypeRepository> {
  return {
    getByTenantId: vi.fn(),
    getById: vi.fn(),
  };
}

function mockCountyRepo(): MockedObject<ICountyRepository> {
  return {
    getByIncidentId: vi.fn(),
    getAll: vi.fn(),
  };
}

function mockAgencyRepo(): MockedObject<IAgencyRepository> {
  return {
    getByIncidentId: vi.fn(),
    getByTenantId: vi.fn(),
  };
}

function mockCommandTeamRepo(): MockedObject<ICommandTeamRepository> {
  return {
    getById: vi.fn(),
    getByTenantId: vi.fn(),
  };
}

function mockPerimeterRepo(): MockedObject<IPerimeterRepository> {
  return {
    getByIncidentId: vi.fn(),
    save: vi.fn(),
  };
}

function mockWildfireMetadataRepo(): MockedObject<IWildfireMetadataRepository> {
  return {
    getByIncidentId: vi.fn(),
    save: vi.fn(),
  };
}

function mockResourceUrlRepo(): MockedObject<IResourceUrlRepository> {
  return {
    save: vi.fn(),
    getByIncidentId: vi.fn(),
    deleteByIncidentId: vi.fn(),
    replaceIncidentResourceUrls: vi.fn(),
  };
}

function mockAuthzService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

function mockIncidentPublisher(): MockedObject<IIncidentPublisher> {
  return {
    publish: vi.fn(),
    close: vi.fn(),
  };
}

describe('IncidentService', () => {
  let incidentRepo: MockedObject<IIncidentRepository>;
  let countyRepo: MockedObject<ICountyRepository>;
  let agencyRepo: MockedObject<IAgencyRepository>;
  let commandTeamRepo: MockedObject<ICommandTeamRepository>;
  let perimeterRepo: MockedObject<IPerimeterRepository>;
  let wildfireMetadataRepo: MockedObject<IWildfireMetadataRepository>;
  let resourceUrlRepo: MockedObject<IResourceUrlRepository>;
  let incidentStatusRepo: MockedObject<IIncidentStatusRepository>;
  let incidentTypeRepo: MockedObject<IIncidentTypeRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let incidentPublisher: MockedObject<IIncidentPublisher>;
  let service: IncidentService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');
  const validIncidentTypeId = new UUID('550e8400-e29b-41d4-a716-446655440003');
  const validIncidentStatusId = new UUID('550e8400-e29b-41d4-a716-446655440004');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    incidentRepo = mockIncidentRepo();
    countyRepo = mockCountyRepo();
    agencyRepo = mockAgencyRepo();
    commandTeamRepo = mockCommandTeamRepo();
    perimeterRepo = mockPerimeterRepo();
    wildfireMetadataRepo = mockWildfireMetadataRepo();
    resourceUrlRepo = mockResourceUrlRepo();
    incidentStatusRepo = mockIncidentStatusRepo();
    incidentTypeRepo = mockIncidentTypeRepo();
    incidentPublisher = mockIncidentPublisher();
    service = new IncidentService(
      authzService,
      incidentRepo,
      incidentStatusRepo,
      incidentTypeRepo,
      countyRepo,
      agencyRepo,
      commandTeamRepo,
      perimeterRepo,
      wildfireMetadataRepo,
      resourceUrlRepo,
      incidentPublisher,
    );
  });

  describe('createIncident', () => {
    it('should create a new incident successfully with required fields only', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Wildfire at Pine Forest',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident({
        tenantId: validTenantId,
        name: payload.name,
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: payload.state,
        startedAt: payload.startedAt,
      });

      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      const result = await service.createIncident(payload, validTenantId, principal);

      expect(result).toBe(mockCreatedIncident);
      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:create', {
        kind: 'incident',
        name: payload.name,
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident`,
      });
      expect(incidentRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should create incident with all optional fields provided', async () => {
      const geomPoint = { type: 'Point' as const, coordinates: [-122.4194, 37.7749] };
      const payload = {
        tenantId: validTenantId,
        name: 'Complex Incident',
        description: 'Detailed description',
        incidentTypeId: validIncidentTypeId,
        incidentSubTypeId: new UUID(),
        incidentStatus: validIncidentStatusId,
        state: '06',
        counties: ['06001', '06013'],
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
        endedAt: new Date('2025-10-13T12:30:00.000Z'),
        workspaceId: new UUID(),
        incidentCommandTeam: new UUID(),
        adminUnits: ['Unit-A', 'Unit-B'],
        locationDescription: 'North side of Pine Forest',
        geom: geomPoint,
        isPublic: true,
        hasAttachments: false,
        parentIncidentId: new UUID(),
        hyperlinks: [{ url: 'https://example.com' }],
      };

      const mockCreatedIncident = createMockIncident(payload);
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      const result = await service.createIncident(payload, validTenantId, principal);

      expect(result).toBe(mockCreatedIncident);
      expect(incidentRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should enforce authorization before creating incident', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident();
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:create', {
        kind: 'incident',
        name: payload.name,
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident`,
      });
      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should throw error when name is empty', async () => {
      const payload = {
        tenantId: validTenantId,
        name: '',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      await expect(service.createIncident(payload, validTenantId, principal)).rejects.toThrow(BadValueError);
      expect(incidentRepo.save).not.toHaveBeenCalled();
    });

    it('should throw error when name is only whitespace', async () => {
      const payload = {
        tenantId: validTenantId,
        name: '   ',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      await expect(service.createIncident(payload, validTenantId, principal)).rejects.toThrow(BadValueError);
      expect(incidentRepo.save).not.toHaveBeenCalled();
    });

    it('should throw error when state is empty', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      await expect(service.createIncident(payload, validTenantId, principal)).rejects.toThrow(BadValueError);
      expect(incidentRepo.save).not.toHaveBeenCalled();
    });

    it('should trim incident name before saving', async () => {
      const payload = {
        tenantId: validTenantId,
        name: '  Wildfire at Pine Forest  ',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident({
        name: 'Wildfire at Pine Forest',
      });
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, validTenantId, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.name).toBe('Wildfire at Pine Forest');
    });

    it('should handle authorization failure', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.createIncident(payload, validTenantId, principal)).rejects.toThrow('Unauthorized');
      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentRepo.save).not.toHaveBeenCalled();
    });

    it('should handle repository failure', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      incidentRepo.save.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.createIncident(payload, validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );
      expect(incidentRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should set default values for optional boolean fields', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident();
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, validTenantId, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.isPublic).toBe(false);
      expect(savedIncident.attributes.hasAttachments).toBe(false);
    });

    it('should handle undefined description correctly', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident();
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, validTenantId, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.description).toBeUndefined();
    });

    it('should use userId from principal for createdBy and updatedBy', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident();
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, validTenantId, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.createdBy).toBe(validUserId);
      expect(savedIncident.updatedBy).toBe(validUserId);
    });
  });

  describe('getIncidentDetails', () => {
    const testIncidentId = new UUID('797b7316-6265-41f6-903b-ad7678abe358');
    const commandTeamId = new UUID();

    it('should return incident details with all related data', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Wildfire at Pine Forest 1',
        incidentCommandTeam: commandTeamId,
      });

      const mockCountyDetails = [
        new County(new UUID(), {
          name: 'Los Angeles',
          stateId: new UUID(),
          fipsCode: '06037',
          fipsCounty: '037',
        }),
      ];

      const mockAgencyDetails = [
        new Agency(
          {
            name: 'California Fire Department',
            tenantId: validTenantId,
          },
          { id: new UUID(), createdBy: validUserId, updatedBy: validUserId },
        ),
      ];

      const mockCommandTeamDetails = new CommandTeam(
        {
          name: 'Alpha Team',
          description: 'Primary response team',
          tenantId: validTenantId,
        },
        { id: commandTeamId, createdBy: validUserId, updatedBy: validUserId },
      );

      const mockWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          cause: new UUID(),
          acresBurned: 150.5,
          fuelType: 'Timber',
          containmentPercentage: 45,
          expectedFullContainmentDate: new Date('2025-10-20T00:00:00.000Z'),
        },
        {
          id: new UUID(),
          createdAt: new Date('2025-10-15T08:48:07.472Z'),
          updatedAt: new Date('2025-10-15T08:48:07.472Z'),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      const mockPerimeters = [
        new Perimeter(
          {
            tenantId: validTenantId,
            incidentId: testIncidentId,
            active: true,
            affectedArea: 200.75,
            affectedAreaUnitOfMeasure: 'acres',
          },
          {
            id: new UUID(),
            createdAt: new Date('2025-10-15T08:48:07.472Z'),
            updatedAt: new Date('2025-10-15T08:48:07.472Z'),
            createdBy: validUserId,
            updatedBy: validUserId,
          },
        ),
      ];

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue(mockCountyDetails);
      agencyRepo.getByIncidentId.mockResolvedValue(mockAgencyDetails);
      commandTeamRepo.getById.mockResolvedValue(mockCommandTeamDetails);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(mockWildfireMetadata);
      perimeterRepo.getByIncidentId.mockResolvedValue(mockPerimeters);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      const result = await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(result.incident).toBe(mockIncident);
      expect(result.countyDetails).toBe(mockCountyDetails);
      expect(result.agencyDetails).toBe(mockAgencyDetails);
      expect(result.commandTeamDetails).toBe(mockCommandTeamDetails);
      expect(result.wildfireMetadata).toBe(mockWildfireMetadata);
      expect(result.perimeters).toBe(mockPerimeters);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:read', {
        kind: 'incident',
        id: testIncidentId.attributes.value,
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident/${testIncidentId.attributes.value}`,
      });

      expect(incidentRepo.getById).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(countyRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(agencyRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(commandTeamRepo.getById).toHaveBeenCalledWith(commandTeamId, validTenantId);
      expect(wildfireMetadataRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(perimeterRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
    });

    it('should return incident details with minimal data (no related entities)', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Small Incident',
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      const result = await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(result.incident).toBe(mockIncident);
      expect(result.countyDetails).toHaveLength(0);
      expect(result.agencyDetails).toHaveLength(0);
      expect(result.commandTeamDetails).toBeUndefined();
      expect(result.wildfireMetadata).toBeUndefined();
      expect(result.perimeters).toHaveLength(0);
    });

    it('should enforce authorization before retrieving incident details', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:read', {
        kind: 'incident',
        id: testIncidentId.attributes.value,
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident/${testIncidentId.attributes.value}`,
      });
      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundError when incident is not found', async () => {
      incidentRepo.getById.mockResolvedValue(null);

      await expect(service.getIncidentDetails(testIncidentId, validTenantId, principal)).rejects.toThrow(NotFoundError);

      await expect(service.getIncidentDetails(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Incident with id',
      );
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getIncidentDetails(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );
      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentRepo.getById).not.toHaveBeenCalled();
    });

    it('should handle repository failure', async () => {
      incidentRepo.getById.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getIncidentDetails(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );
      expect(incidentRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should return complete wildfire metadata when present', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const causeId = new UUID();
      const mockWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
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
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(mockWildfireMetadata);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      const result = await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(result.wildfireMetadata).not.toBeNull();
      expect(result.wildfireMetadata?.cause).toBe(causeId);
      expect(result.wildfireMetadata?.acresBurned).toBe(500.25);
      expect(result.wildfireMetadata?.containmentPercentage).toBe(75);
    });

    it('should return multiple perimeters when present', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const mockPerimeters = [
        new Perimeter(
          {
            tenantId: validTenantId,
            incidentId: testIncidentId,
            active: true,
            affectedArea: 100,
            affectedAreaUnitOfMeasure: 'acres',
          },
          {
            id: new UUID(),
            createdAt: new Date('2025-10-15T08:00:00.000Z'),
            updatedAt: new Date('2025-10-15T08:00:00.000Z'),
            createdBy: validUserId,
            updatedBy: validUserId,
          },
        ),
        new Perimeter(
          {
            tenantId: validTenantId,
            incidentId: testIncidentId,
            active: false,
            affectedArea: 50,
            affectedAreaUnitOfMeasure: 'acres',
          },
          {
            id: new UUID(),
            createdAt: new Date('2025-10-14T08:00:00.000Z'),
            updatedAt: new Date('2025-10-14T08:00:00.000Z'),
            createdBy: validUserId,
            updatedBy: validUserId,
          },
        ),
      ];

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue(mockPerimeters);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      const result = await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(result.perimeters).toHaveLength(2);
      expect(result.perimeters[0].active).toBe(true);
      expect(result.perimeters[1].active).toBe(false);
    });

    it('should return command team details when present', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        incidentCommandTeam: commandTeamId,
      });

      const mockCommandTeamDetails = new CommandTeam(
        {
          name: 'Beta Team',
          tenantId: validTenantId,
        },
        {
          id: commandTeamId,
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(mockCommandTeamDetails);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      resourceUrlRepo.getByIncidentId.mockResolvedValue([]);

      const result = await service.getIncidentDetails(testIncidentId, validTenantId, principal);

      expect(result.commandTeamDetails).not.toBeUndefined();
      expect(result.commandTeamDetails?.attributes.name).toBe('Beta Team');
      expect(result.commandTeamDetails?.attributes.description).toBeUndefined();
    });
  });

  describe('updateIncident', () => {
    const testIncidentId = new UUID('797b7316-6265-41f6-903b-ad7678abe358');

    it('should update incident with basic fields', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Original Name',
        description: 'Original description',
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Updated Name',
        description: 'Updated description',
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = {
        name: 'Updated Name',
        description: 'Updated description',
      };

      const result = await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:update', {
        kind: 'incident',
        id: testIncidentId.attributes.value,
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident/${testIncidentId.attributes.value}`,
      });
      expect(incidentRepo.getById).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(incidentRepo.save).toHaveBeenCalled();
      expect(result).toBe(updatedIncident);
    });

    it('should throw NotFoundError when incident does not exist', async () => {
      incidentRepo.getById.mockResolvedValue(null);

      const payload = { name: 'Updated Name' };

      await expect(service.updateIncident(testIncidentId, payload, validTenantId, principal)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should update incident status', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newStatusId = new UUID();
      const payload = { incidentStatus: newStatusId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update incident dates', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newEndedAt = new Date('2025-10-14T18:00:00.000Z');
      const payload = { endedAt: newEndedAt };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should mark incident as public', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: false,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = { isPublic: true };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update counties', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      incidentRepo.replaceIncidentCounties = vi.fn().mockResolvedValue(undefined);

      const countyId1 = new UUID();
      const countyId2 = new UUID();
      const payload = { countyIds: [countyId1, countyId2] };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.replaceIncidentCounties).toHaveBeenCalledWith(
        testIncidentId,
        [countyId1, countyId2],
        validTenantId,
        validUserId,
      );
    });

    it('should update agencies', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      incidentRepo.replaceIncidentAgencies = vi.fn().mockResolvedValue(undefined);

      const agencyId1 = new UUID();
      const agencyId2 = new UUID();
      const payload = { agencyIds: [agencyId1, agencyId2] };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.replaceIncidentAgencies).toHaveBeenCalledWith(
        testIncidentId,
        [agencyId1, agencyId2],
        validTenantId,
        validUserId,
      );
    });

    it('should update existing wildfire metadata', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const existingWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          containmentPercentage: 25,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(existingWildfireMetadata);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue(existingWildfireMetadata);

      const payload = {
        wildfireMetadata: {
          containmentPercentage: 50,
          acresBurned: 1000,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
    });

    it('should create new wildfire metadata when none exists', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue({} as WildfireMetadata);

      const payload = {
        wildfireMetadata: {
          containmentPercentage: 25,
          acresBurned: 500,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
    });

    it('should update existing perimeter', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const activePerimeter = new Perimeter(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([activePerimeter]);
      perimeterRepo.save = vi.fn().mockResolvedValue(activePerimeter);

      const payload = {
        perimeter: {
          affectedArea: 200,
          affectedAreaUnitOfMeasure: 'acres',
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(perimeterRepo.save).toHaveBeenCalled();
    });

    it('should create new perimeter when none exists', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      perimeterRepo.save = vi.fn().mockResolvedValue({} as Perimeter);

      const payload = {
        perimeter: {
          affectedArea: 150,
          affectedAreaUnitOfMeasure: 'acres',
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.save).toHaveBeenCalled();
    });

    it('should replace resource URLs', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      resourceUrlRepo.replaceIncidentResourceUrls = vi.fn().mockResolvedValue(undefined);

      const payload = {
        resourceUrls: [
          { name: 'Map', link: 'https://example.com/map' },
          { name: 'Report', link: 'https://example.com/report' },
        ],
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(resourceUrlRepo.replaceIncidentResourceUrls).toHaveBeenCalledWith(
        testIncidentId,
        payload.resourceUrls,
        validUserId,
      );
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      const payload = { name: 'Updated Name' };

      await expect(service.updateIncident(testIncidentId, payload, validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );
    });

    it('should update incident type using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newIncidentTypeId = new UUID();
      const payload = { incidentTypeId: newIncidentTypeId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.incidentTypeId).toBe(newIncidentTypeId);
    });

    it('should update incident subtype using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newSubTypeId = new UUID();
      const payload = { incidentSubTypeId: newSubTypeId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update state using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        state: '06',
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        state: '12',
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = { state: '12' };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.state).toBe('12');
    });

    it('should update workspace using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newWorkspaceId = new UUID();
      const payload = { workspaceId: newWorkspaceId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update incident command team using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newCommandTeamId = new UUID();
      const payload = { incidentCommandTeam: newCommandTeamId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update location description using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = { locationDescription: 'Near the river crossing' };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update geometry using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newGeom = { type: 'Point' as const, coordinates: [-120.5, 38.5] };
      const payload = { geom: newGeom };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update hasAttachments using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        hasAttachments: false,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        hasAttachments: true,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = { hasAttachments: true };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update parent incident using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const parentIncidentId = new UUID();
      const payload = { parentIncidentId };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update hyperlinks using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const payload = { hyperlinks: [{ url: 'https://example.com/info' }] };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
    });

    it('should update wildfire metadata cause using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const existingWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          containmentPercentage: 25,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(existingWildfireMetadata);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue(existingWildfireMetadata);

      const causeId = new UUID();
      const payload = {
        wildfireMetadata: {
          cause: causeId,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
      expect(existingWildfireMetadata.cause).toBe(causeId);
    });

    it('should update wildfire metadata fuel type using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const existingWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          containmentPercentage: 25,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(existingWildfireMetadata);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue(existingWildfireMetadata);

      const payload = {
        wildfireMetadata: {
          fuelType: 'Brush',
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
      expect(existingWildfireMetadata.fuelType).toBe('Brush');
    });

    it('should update wildfire metadata expected containment date using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const existingWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          containmentPercentage: 25,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(existingWildfireMetadata);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue(existingWildfireMetadata);

      const expectedDate = new Date('2025-12-31');
      const payload = {
        wildfireMetadata: {
          expectedFullContainmentDate: expectedDate,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
      expect(existingWildfireMetadata.expectedFullContainmentDate).toBe(expectedDate);
    });

    it('should update wildfire metadata control date using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const existingWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          containmentPercentage: 25,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(existingWildfireMetadata);
      wildfireMetadataRepo.save = vi.fn().mockResolvedValue(existingWildfireMetadata);

      const controlDate = new Date('2025-12-25');
      const payload = {
        wildfireMetadata: {
          controlDate,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(wildfireMetadataRepo.save).toHaveBeenCalled();
      expect(existingWildfireMetadata.controlDate).toBe(controlDate);
    });

    it('should update perimeter name using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const activePerimeter = new Perimeter(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([activePerimeter]);
      perimeterRepo.save = vi.fn().mockResolvedValue(activePerimeter);

      const payload = {
        perimeter: {
          name: 'Northern Perimeter',
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.save).toHaveBeenCalled();
      expect(activePerimeter.name).toBe('Northern Perimeter');
    });

    it('should update perimeter description using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const activePerimeter = new Perimeter(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([activePerimeter]);
      perimeterRepo.save = vi.fn().mockResolvedValue(activePerimeter);

      const payload = {
        perimeter: {
          description: 'Updated perimeter boundary',
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.save).toHaveBeenCalled();
      expect(activePerimeter.description).toBe('Updated perimeter boundary');
    });

    it('should update perimeter active status using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const activePerimeter = new Perimeter(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([activePerimeter]);
      perimeterRepo.save = vi.fn().mockResolvedValue(activePerimeter);

      const payload = {
        perimeter: {
          active: false,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.save).toHaveBeenCalled();
      expect(activePerimeter.active).toBe(false);
    });

    it('should update perimeter geometry using entity method', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
      });

      const activePerimeter = new Perimeter(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          active: true,
          affectedArea: 100,
        },
        {
          id: new UUID(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      const newGeom = {
        type: 'Polygon' as const,
        coordinates: [
          [
            [0, 0],
            [2, 0],
            [2, 2],
            [0, 2],
            [0, 0],
          ],
        ],
      };

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);
      perimeterRepo.getByIncidentId.mockResolvedValue([activePerimeter]);
      perimeterRepo.save = vi.fn().mockResolvedValue(activePerimeter);

      const payload = {
        perimeter: {
          geom: newGeom,
        },
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(perimeterRepo.save).toHaveBeenCalled();
      expect(activePerimeter.geom).toBe(newGeom);
    });

    it('should update multiple incident fields in a single request', async () => {
      const existingIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Original Name',
        description: 'Original description',
        isPublic: false,
      });

      const updatedIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Updated Name',
        description: 'Updated description',
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(existingIncident);
      incidentRepo.save.mockResolvedValue(updatedIncident);

      const newIncidentTypeId = new UUID();
      const newWorkspaceId = new UUID();
      const payload = {
        name: 'Updated Name',
        description: 'Updated description',
        isPublic: true,
        incidentTypeId: newIncidentTypeId,
        workspaceId: newWorkspaceId,
        state: '12',
      };

      await service.updateIncident(testIncidentId, payload, validTenantId, principal);

      expect(incidentRepo.save).toHaveBeenCalled();
      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.name).toBe('Updated Name');
      expect(savedIncident.attributes.isPublic).toBe(true);
    });
  });

  describe('getIncidentList', () => {
    it('should return incidents with status/type/agencies populated', async () => {
      const incidentStatusId = new UUID();
      const incidentTypeId = new UUID();
      const incident = Incident.create(
        {
          tenantId: validTenantId,
          name: 'List Incident',
          incidentStatus: incidentStatusId,
          incidentTypeId: incidentTypeId,
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
        },
        validUserId,
        validUserId,
      );

      const incidentListResult = {
        incidents: [incident],
        pagination: { total: 1, page: 1, limit: 20 },
      };

      // Mock repository and related lookups
      incidentRepo.getIncidentList.mockResolvedValue(incidentListResult as any);
      const status = {
        id: new UUID(),
        attributes: { tenantId: new UUID(), value: 'Active', active: true },
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: validUserId,
        updatedBy: validUserId,
      } as any;
      const type = {
        id: new UUID(),
        attributes: {
          tenantId: new UUID(),
          value: 'Wildfire',
          active: true,
          description: undefined,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: validUserId,
        updatedBy: validUserId,
      } as any;

      incidentStatusRepo.getById.mockResolvedValue(status as any);
      incidentTypeRepo.getById.mockResolvedValue(type as any);
      agencyRepo.getByIncidentId.mockResolvedValue([] as any);

      const result = await service.getIncidentList(
        { tenantId: validTenantId, pagination: { page: 1, limit: 20 } } as any,
        principal as any,
      );

      expect(result.pagination).toEqual({ total: 1, page: 1, limit: 20 });
      expect(result.incidents).toHaveLength(1);
      expect((incidentRepo.getIncidentList as any).mock).toBeDefined();
      expect(incidentStatusRepo.getById).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getById).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundError when incident status is missing', async () => {
      const incidentStatusId = new UUID();
      const incidentTypeId = new UUID();
      const incident = Incident.create(
        {
          tenantId: validTenantId,
          name: 'List Incident Missing Status',
          incidentStatus: incidentStatusId,
          incidentTypeId: incidentTypeId,
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
        },
        validUserId,
        validUserId,
      );

      (incidentRepo.getIncidentList as any).mockResolvedValue({
        incidents: [incident],
        pagination: { total: 1, page: 1, limit: 20 },
      });
      incidentStatusRepo.getById.mockResolvedValue(null as any);
      incidentTypeRepo.getById.mockResolvedValue({
        id: new UUID(),
        attributes: {
          tenantId: new UUID(),
          value: 'Wildfire',
          active: true,
          description: undefined,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: validUserId,
        updatedBy: validUserId,
      } as any);

      await expect(service.getIncidentList({ tenantId: validTenantId } as any, principal as any)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should throw NotFoundError when incident type is missing', async () => {
      const incidentStatusId = new UUID();
      const incidentTypeId = new UUID();
      const incident = Incident.create(
        {
          tenantId: validTenantId,
          name: 'List Incident Missing Type',
          incidentStatus: incidentStatusId,
          incidentTypeId: incidentTypeId,
          state: '06',
          startedAt: new Date(),
          isPublic: false,
          hasAttachments: false,
        },
        validUserId,
        validUserId,
      );

      (incidentRepo.getIncidentList as any).mockResolvedValue({
        incidents: [incident],
        pagination: { total: 1, page: 1, limit: 20 },
      });
      incidentStatusRepo.getById.mockResolvedValue({
        id: new UUID(),
        attributes: { tenantId: new UUID(), value: 'Active', active: true },
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: validUserId,
        updatedBy: validUserId,
      } as any);
      incidentTypeRepo.getById.mockResolvedValue(null as any);

      await expect(service.getIncidentList({ tenantId: validTenantId } as any, principal as any)).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('publishIncident', () => {
    const testIncidentId = new UUID('797b7316-6265-41f6-903b-ad7678abe358');

    it('should publish a public incident successfully', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Wildfire Incident',
        isPublic: true,
      });

      const mockCounties = [
        {
          id: new UUID(),
          attributes: {
            name: 'Los Angeles',
            stateId: new UUID(),
            fipsCode: '06037',
            fipsCounty: '037',
          },
        } as County,
      ];

      const mockAgencies = [
        new Agency(
          {
            name: 'Cal Fire',
            tenantId: validTenantId,
          },
          { id: new UUID(), createdBy: validUserId, updatedBy: validUserId },
        ),
      ];

      const mockPerimeters = [
        new Perimeter(
          {
            tenantId: validTenantId,
            incidentId: testIncidentId,
            active: true,
            affectedArea: 100,
            affectedAreaUnitOfMeasure: 'acres',
          },
          {
            id: new UUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: validUserId,
            updatedBy: validUserId,
          },
        ),
      ];

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue(mockCounties);
      agencyRepo.getByIncidentId.mockResolvedValue(mockAgencies);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue(mockPerimeters);
      incidentPublisher.publish.mockResolvedValue(undefined);

      await service.publishIncident(testIncidentId, validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'incident:publish',
        expect.objectContaining({
          kind: 'incident',
          id: testIncidentId.attributes.value,
          tenant: validTenantId,
        }),
      );
      expect(incidentRepo.getById).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(incidentPublisher.publish).toHaveBeenCalledTimes(1);
      expect(incidentPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          incident: mockIncident,
          counties: mockCounties,
          agencies: mockAgencies,
          perimeters: mockPerimeters,
          eventType: 'CREATED',
          publishedAt: expect.any(Number),
        }),
      );
    });

    it('should publish incident with all related data including wildfire metadata and command team', async () => {
      const commandTeamId = new UUID();
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Complex Wildfire',
        isPublic: true,
        incidentCommandTeam: commandTeamId,
      });

      const mockCommandTeam = new CommandTeam(
        {
          name: 'Alpha Team',
          description: 'Primary response team',
          tenantId: validTenantId,
        },
        { id: commandTeamId, createdBy: validUserId, updatedBy: validUserId },
      );

      const mockWildfireMetadata = new WildfireMetadata(
        {
          tenantId: validTenantId,
          incidentId: testIncidentId,
          cause: new UUID(),
          acresBurned: 500.5,
          fuelType: 'Timber',
          containmentPercentage: 75,
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: validUserId,
          updatedBy: validUserId,
        },
      );

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(mockCommandTeam);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(mockWildfireMetadata);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockResolvedValue(undefined);

      await service.publishIncident(testIncidentId, validTenantId, principal);

      expect(incidentPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          incident: mockIncident,
          commandTeam: mockCommandTeam,
          wildfireMetadata: mockWildfireMetadata,
        }),
      );
    });

    it('should throw error when incident publisher is not configured', async () => {
      // Create a new service without publisher
      const serviceWithoutPublisher = new IncidentService(
        authzService,
        incidentRepo,
        incidentStatusRepo,
        incidentTypeRepo,
        countyRepo,
        agencyRepo,
        commandTeamRepo,
        perimeterRepo,
        wildfireMetadataRepo,
        resourceUrlRepo,
        null, // No publisher
      );

      await expect(serviceWithoutPublisher.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Incident publisher is not configured',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should throw NotFoundError when incident does not exist', async () => {
      incidentRepo.getById.mockResolvedValue(null);

      await expect(service.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow(NotFoundError);
      await expect(service.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow(
        `Incident with id ${testIncidentId.attributes.value} not found`,
      );
      expect(incidentPublisher.publish).not.toHaveBeenCalled();
    });

    it('should throw error when trying to publish a private incident', async () => {
      const mockPrivateIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Private Incident',
        isPublic: false, // Not public
      });

      incidentRepo.getById.mockResolvedValue(mockPrivateIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);

      await expect(service.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Only public incidents can be published',
      );
      expect(incidentPublisher.publish).not.toHaveBeenCalled();
    });

    it('should enforce authorization before publishing', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow('Unauthorized');
      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'incident:publish',
        expect.objectContaining({
          kind: 'incident',
          id: testIncidentId.attributes.value,
          tenant: validTenantId,
        }),
      );
      expect(incidentRepo.getById).not.toHaveBeenCalled();
      expect(incidentPublisher.publish).not.toHaveBeenCalled();
    });

    it('should handle publisher failure gracefully', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        name: 'Test Incident',
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockRejectedValue(new Error('Failed to publish to Service Bus'));

      await expect(service.publishIncident(testIncidentId, validTenantId, principal)).rejects.toThrow(
        'Failed to publish to Service Bus',
      );
      expect(incidentPublisher.publish).toHaveBeenCalled();
    });

    it('should fetch all related entities in parallel', async () => {
      const commandTeamId = new UUID();
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: true,
        incidentCommandTeam: commandTeamId,
      });

      const mockCommandTeam = new CommandTeam(
        {
          name: 'Test Team',
          tenantId: validTenantId,
        },
        { id: commandTeamId, createdBy: validUserId, updatedBy: validUserId },
      );

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(mockCommandTeam);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockResolvedValue(undefined);

      await service.publishIncident(testIncidentId, validTenantId, principal);

      // Verify all repos were called
      expect(countyRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(agencyRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(commandTeamRepo.getById).toHaveBeenCalledWith(commandTeamId, validTenantId);
      expect(wildfireMetadataRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
      expect(perimeterRepo.getByIncidentId).toHaveBeenCalledWith(testIncidentId, validTenantId);
    });

    it('should not include command team when incident does not have one', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockResolvedValue(undefined);

      await service.publishIncident(testIncidentId, validTenantId, principal);

      expect(commandTeamRepo.getById).not.toHaveBeenCalled();
      expect(incidentPublisher.publish).toHaveBeenCalledWith(
        expect.not.objectContaining({
          commandTeam: expect.anything(),
        }),
      );
    });

    it('should include publishedAt timestamp in the event', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockResolvedValue(undefined);

      const beforePublish = Date.now();
      await service.publishIncident(testIncidentId, validTenantId, principal);
      const afterPublish = Date.now();

      expect(incidentPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          publishedAt: expect.any(Number),
        }),
      );

      const [[publishedEvent]] = incidentPublisher.publish.mock.calls;
      expect(publishedEvent.publishedAt).toBeGreaterThanOrEqual(beforePublish);
      expect(publishedEvent.publishedAt).toBeLessThanOrEqual(afterPublish);
    });

    it('should set eventType to CREATED', async () => {
      const mockIncident = createMockIncident({
        id: testIncidentId,
        tenantId: validTenantId,
        isPublic: true,
      });

      incidentRepo.getById.mockResolvedValue(mockIncident);
      countyRepo.getByIncidentId.mockResolvedValue([]);
      agencyRepo.getByIncidentId.mockResolvedValue([]);
      commandTeamRepo.getById.mockResolvedValue(null);
      wildfireMetadataRepo.getByIncidentId.mockResolvedValue(null);
      perimeterRepo.getByIncidentId.mockResolvedValue([]);
      incidentPublisher.publish.mockResolvedValue(undefined);

      await service.publishIncident(testIncidentId, validTenantId, principal);

      expect(incidentPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'CREATED',
        }),
      );
    });
  });
});
