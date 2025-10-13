import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { IncidentService } from './incident.service';
import { Incident } from '@domain/entities';
import type { IncidentAttributes } from '@domain/entities/incident';
import type { IIncidentRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError } from '@intterra/errors';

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
    description: 'Test Description',
    incidentTypeId,
    incidentSubTypeId: null,
    incidentStatus,
    state: '06',
    counties: null,
    startedAt: new Date('2025-10-13T10:00:00.000Z'),
    endedAt: null,
    workspaceId: null,
    incidentCommandTeam: null,
    adminUnits: null,
    locationDescription: null,
    geom: null,
    isPublic: false,
    hasAttachments: false,
    parentIncidentId: null,
    hyperlinks: null,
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
  };
}

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('IncidentService', () => {
  let incidentRepo: MockedObject<IIncidentRepository>;
  let authService: MockedObject<IAuthorizationService>;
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
    authService = mockAuthService();
    incidentRepo = mockIncidentRepo();
    service = new IncidentService(authService, incidentRepo);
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

      const result = await service.createIncident(payload, principal);

      expect(result).toBe(mockCreatedIncident);
      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:create', {
        kind: 'incident',
        name: payload.name,
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident`,
      });
      expect(incidentRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should create incident with all optional fields provided', async () => {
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
        geom: { type: 'Point', coordinates: [-122.4194, 37.7749] },
        isPublic: true,
        hasAttachments: false,
        parentIncidentId: new UUID(),
        hyperlinks: [{ url: 'https://example.com' }],
      };

      const mockCreatedIncident = createMockIncident(payload);
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      const result = await service.createIncident(payload, principal);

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

      await service.createIncident(payload, principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident:create', {
        kind: 'incident',
        name: payload.name,
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident`,
      });
      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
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

      await expect(service.createIncident(payload, principal)).rejects.toThrow(BadValueError);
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

      await expect(service.createIncident(payload, principal)).rejects.toThrow(BadValueError);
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

      await expect(service.createIncident(payload, principal)).rejects.toThrow(BadValueError);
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

      await service.createIncident(payload, principal);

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

      authService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.createIncident(payload, principal)).rejects.toThrow('Unauthorized');
      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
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

      await expect(service.createIncident(payload, principal)).rejects.toThrow(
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

      await service.createIncident(payload, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.isPublic).toBe(false);
      expect(savedIncident.attributes.hasAttachments).toBe(false);
    });

    it('should handle null description correctly', async () => {
      const payload = {
        tenantId: validTenantId,
        name: 'Test Incident',
        description: null,
        incidentTypeId: validIncidentTypeId,
        incidentStatus: validIncidentStatusId,
        state: '06',
        startedAt: new Date('2025-10-13T10:30:00.000Z'),
      };

      const mockCreatedIncident = createMockIncident({ description: null });
      incidentRepo.save.mockResolvedValue(mockCreatedIncident);

      await service.createIncident(payload, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.attributes.description).toBeNull();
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

      await service.createIncident(payload, principal);

      const [[savedIncident]] = incidentRepo.save.mock.calls;
      expect(savedIncident.createdBy).toBe(validUserId);
      expect(savedIncident.updatedBy).toBe(validUserId);
    });
  });
});
