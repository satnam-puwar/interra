import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { AgencyService } from './agency.service';
import { Agency } from '@domain/entities';
import type { AgencyAttributes } from '@domain/entities/agency';
import type { IAgencyRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockAgency(
  overrides: Partial<AgencyAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }> = {},
): Agency {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const agencyId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: AgencyAttributes = {
    tenantId,
    name: 'Test Agency',
    description: 'Test Description',
    ...attributeOverrides,
  };

  return new Agency(attributes, {
    id: agencyId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

function mockAgencyRepo(): MockedObject<IAgencyRepository> {
  return {
    getByTenantId: vi.fn(),
    getByIncidentId: vi.fn(),
  };
}

function mockAuthzService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('AgencyService', () => {
  let agencyRepo: MockedObject<IAgencyRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let service: AgencyService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    agencyRepo = mockAgencyRepo();
    service = new AgencyService(authzService, agencyRepo);
  });

  describe('getAgencies', () => {
    it('should return all agencies for a tenant successfully', async () => {
      const mockAgencies = [
        createMockAgency({
          name: 'Fire Department',
          description: 'Primary fire response agency',
          tenantId: validTenantId,
        }),
        createMockAgency({
          name: 'Police Department',
          description: 'Law enforcement agency',
          tenantId: validTenantId,
        }),
        createMockAgency({
          name: 'EMS',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(3);
      expect(result.agencies[0]).toEqual({
        id: mockAgencies[0].id,
        name: 'Fire Department',
        description: 'Primary fire response agency',
      });
      expect(result.agencies[1]).toEqual({
        id: mockAgencies[1].id,
        name: 'Police Department',
        description: 'Law enforcement agency',
      });
      expect(result.agencies[2]).toEqual({
        id: mockAgencies[2].id,
        name: 'EMS',
        description: null,
      });

      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no agencies exist for tenant', async () => {
      agencyRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toEqual([]);
      expect(result.agencies).toHaveLength(0);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should enforce authorization before fetching agencies', async () => {
      const mockAgencies = [
        createMockAgency({
          name: 'Test Agency',
          tenantId: validTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      await service.getAgencies(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'agency:read', {
        kind: 'agency',
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/agency`,
      });

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      agencyRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getAgencies(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getAgencies(validTenantId, principal)).rejects.toThrow('Unauthorized');

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(agencyRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should return agencies with null descriptions', async () => {
      const mockAgencies = [
        createMockAgency({
          name: 'Agency With Description',
          description: 'This has a description',
          tenantId: validTenantId,
        }),
        createMockAgency({
          name: 'Agency Without Description',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(2);
      expect(result.agencies[0].description).toBe('This has a description');
      expect(result.agencies[1].description).toBeNull();
    });

    it('should handle agencies with special characters', async () => {
      const mockAgencies = [
        createMockAgency({
          name: 'Agency with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          tenantId: validTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(1);
      expect(result.agencies[0].name).toBe('Agency with "quotes" & <tags>');
      expect(result.agencies[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of agencies', async () => {
      const manyAgencies = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockAgency({
            name: `Agency ${index + 1}`,
            description: `Description ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      agencyRepo.getByTenantId.mockResolvedValue(manyAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(100);
      expect(result.agencies[0].name).toBe('Agency 1');
      expect(result.agencies[99].name).toBe('Agency 100');
      expect(agencyRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should preserve exact agency data', async () => {
      const agencyId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockAgency = createMockAgency({
        id: agencyId,
        name: 'Precise Agency',
        description: 'Exact description',
        tenantId: validTenantId,
      });

      agencyRepo.getByTenantId.mockResolvedValue([mockAgency]);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(1);
      const [returnedAgency] = result.agencies;

      expect(returnedAgency.id).toBe(agencyId);
      expect(returnedAgency.name).toBe('Precise Agency');
      expect(returnedAgency.description).toBe('Exact description');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockAgencies = [createMockAgency({ tenantId: validTenantId })];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const [result1, result2] = await Promise.all([
        service.getAgencies(validTenantId, principal),
        service.getAgencies(validTenantId, principal),
      ]);

      expect(result1.agencies).toHaveLength(1);
      expect(result2.agencies).toHaveLength(1);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const tenant1Agencies = [createMockAgency({ tenantId: tenant1Id, name: 'Tenant 1 Agency' })];
      const tenant2Agencies = [createMockAgency({ tenantId: tenant2Id, name: 'Tenant 2 Agency' })];

      agencyRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Agencies)
        .mockResolvedValueOnce(tenant2Agencies);

      const principal1 = { ...principal, tenantId: tenant1Id };
      const principal2 = { ...principal, tenantId: tenant2Id };

      const result1 = await service.getAgencies(tenant1Id, principal1);
      const result2 = await service.getAgencies(tenant2Id, principal2);

      expect(result1.agencies[0].name).toBe('Tenant 1 Agency');
      expect(result2.agencies[0].name).toBe('Tenant 2 Agency');
      expect(agencyRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id);
    });

    it('should not modify or transform the returned agency entities', async () => {
      const originalAgencies = [
        createMockAgency({ name: 'Original Agency 1', tenantId: validTenantId }),
        createMockAgency({ name: 'Original Agency 2', tenantId: validTenantId }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(originalAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(2);
      expect(result.agencies[0].name).toBe('Original Agency 1');
      expect(result.agencies[1].name).toBe('Original Agency 2');
    });

    it('should handle empty string descriptions', async () => {
      const mockAgency = createMockAgency({
        name: 'Agency with Empty Description',
        description: '',
        tenantId: validTenantId,
      });

      agencyRepo.getByTenantId.mockResolvedValue([mockAgency]);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(1);
      expect(result.agencies[0].description).toBe('');
    });

    it('should pass correct parameters to repository method', async () => {
      agencyRepo.getByTenantId.mockResolvedValue([]);

      await service.getAgencies(validTenantId, principal);

      expect(agencyRepo.getByTenantId).toHaveBeenCalledTimes(1);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockAgencies = [createMockAgency({ tenantId: validTenantId })];
      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      await service.getAgencies(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledBefore(agencyRepo.getByTenantId as any);
    });

    it('should extract tenantId from principal correctly', async () => {
      agencyRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toEqual([]);
      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should return consistent data structure', async () => {
      const mockAgencies = [
        createMockAgency({
          name: 'Consistent Agency',
          description: 'Consistent description',
          tenantId: validTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result).toHaveProperty('agencies');
      expect(Array.isArray(result.agencies)).toBe(true);
      expect(result.agencies[0]).toHaveProperty('id');
      expect(result.agencies[0]).toHaveProperty('name');
      expect(result.agencies[0]).toHaveProperty('description');
      expect(result.agencies[0].id).toBeInstanceOf(UUID);
      expect(typeof result.agencies[0].name).toBe('string');
    });

    it('should handle repository returning entities with different tenant IDs', async () => {
      const differentTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockAgencies = [
        createMockAgency({
          name: 'Agency from different tenant',
          tenantId: differentTenantId,
        }),
      ];

      agencyRepo.getByTenantId.mockResolvedValue(mockAgencies);

      const result = await service.getAgencies(validTenantId, principal);

      expect(result.agencies).toHaveLength(1);
      expect(result.agencies[0].name).toBe('Agency from different tenant');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      agencyRepo.getByTenantId.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(service.getAgencies(validTenantId, principal)).rejects.toThrow(
        'Unexpected error',
      );

      expect(agencyRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getAgencies(validTenantId, principal)).rejects.toThrow(
        'Auth service error',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(agencyRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
