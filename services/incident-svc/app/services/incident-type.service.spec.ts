import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { IncidentTypeService } from './incident-type.service';
import { IncidentType } from '@domain/entities';
import type { IncidentTypeAttributes } from '@domain/entities/incident-type';
import type { IIncidentTypeRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockIncidentType(
  overrides: Partial<
    IncidentTypeAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }
  > = {},
): IncidentType {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const incidentTypeId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: IncidentTypeAttributes = {
    tenantId,
    value: 'Test Incident Type',
    active: true,
    ...attributeOverrides,
  };

  return new IncidentType(attributes, {
    id: incidentTypeId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

// Helper function to create mock IncidentTypeRepository
function mockIncidentTypeRepo(): MockedObject<IIncidentTypeRepository> {
  return {
    getByTenantId: vi.fn(),
    getById: vi.fn(),
  };
}

function mockAuthzService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('IncidentTypeService', () => {
  let incidentTypeRepo: MockedObject<IIncidentTypeRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let service: IncidentTypeService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    incidentTypeRepo = mockIncidentTypeRepo();
    service = new IncidentTypeService(authzService, incidentTypeRepo);
  });

  describe('getIncidentTypes', () => {
    it('should return all incident types for a tenant successfully', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Fire',
          description: 'Wildfire incident',
          tenantId: validTenantId,
        }),
        createMockIncidentType({
          value: 'Flood',
          description: 'Flooding incident',
          tenantId: validTenantId,
        }),
        createMockIncidentType({
          value: 'Earthquake',
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId, principal);

      expect(result).toHaveLength(3);
      expect(result).toEqual(mockIncidentTypes);

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no incident types exist for tenant', async () => {
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentTypes(validTenantId, principal);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should enforce authorization before fetching incident types', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Fire',
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      await service.getIncidentTypes(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident-type:read', {
        kind: 'incident-type',
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident-type`,
      });

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      incidentTypeRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getIncidentTypes(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getIncidentTypes(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should preserve exact incident type data', async () => {
      const incidentTypeId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockIncidentType = createMockIncidentType({
        id: incidentTypeId,
        value: 'Precise Type',
        description: 'Exact description',
        tenantId: validTenantId,
      });

      incidentTypeRepo.getByTenantId.mockResolvedValue([mockIncidentType]);

      const result = await service.getIncidentTypes(validTenantId, principal);

      expect(result).toHaveLength(1);
      const [returnedType] = result;

      // Verify exact data is preserved
      expect(returnedType.id).toBe(incidentTypeId);
      expect(returnedType.attributes.value).toBe('Precise Type');
      expect(returnedType.attributes.description).toBe('Exact description');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockIncidentTypes = [createMockIncidentType({ tenantId: validTenantId })];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getIncidentTypes(validTenantId, principal),
        service.getIncidentTypes(validTenantId, principal),
      ]);

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const tenant1Types = [
        createMockIncidentType({ tenantId: tenant1Id, value: 'Tenant 1 Type' }),
      ];
      const tenant2Types = [
        createMockIncidentType({ tenantId: tenant2Id, value: 'Tenant 2 Type' }),
      ];

      incidentTypeRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Types)
        .mockResolvedValueOnce(tenant2Types);

      const principal1 = { ...principal, tenantId: tenant1Id };
      const principal2 = { ...principal, tenantId: tenant2Id };

      const result1 = await service.getIncidentTypes(tenant1Id, principal1);
      const result2 = await service.getIncidentTypes(tenant2Id, principal2);

      expect(result1[0].attributes.value).toBe('Tenant 1 Type');
      expect(result2[0].attributes.value).toBe('Tenant 2 Type');
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id);
    });

    it('should not modify or transform the returned incident type entities', async () => {
      const originalIncidentTypes = [
        createMockIncidentType({ value: 'Original Type 1', tenantId: validTenantId }),
        createMockIncidentType({ value: 'Original Type 2', tenantId: validTenantId }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(originalIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId, principal);

      // Verify the service correctly transforms the entities to DTOs
      expect(result).toHaveLength(2);
      expect(result[0].attributes.value).toBe('Original Type 1');
      expect(result[1].attributes.value).toBe('Original Type 2');
    });

    it('should handle empty string descriptions', async () => {
      const mockIncidentType = createMockIncidentType({
        value: 'Type with Empty Description',
        description: '',
        tenantId: validTenantId,
      });

      incidentTypeRepo.getByTenantId.mockResolvedValue([mockIncidentType]);

      const result = await service.getIncidentTypes(validTenantId, principal);

      expect(result).toHaveLength(1);
      expect(result[0].attributes.description).toBe('');
    });

    it('should pass correct parameters to repository method', async () => {
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      await service.getIncidentTypes(validTenantId, principal);

      // Verify exact parameters passed to repository method
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockIncidentTypes = [createMockIncidentType({ tenantId: validTenantId })];
      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      await service.getIncidentTypes(validTenantId, principal);

      // Authorization should be called before repository
      expect(authzService.enforceOrThrow).toHaveBeenCalledBefore(
        incidentTypeRepo.getByTenantId as any,
      );
    });

    it('should extract tenantId from principal correctly', async () => {
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentTypes(validTenantId, principal);

      expect(result).toEqual([]);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should return consistent data structure', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Consistent Type',
          description: 'Consistent description',
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId, principal);

      // Verify the response structure is consistent
      expect(Array.isArray(result)).toBe(true);
      expect(result[0]).toHaveProperty('id');
      expect(result[0].attributes).toHaveProperty('value');
      expect(result[0].attributes).toHaveProperty('description');
      expect(result[0].id).toBeInstanceOf(UUID);
      expect(typeof result[0].attributes.value).toBe('string');
    });

    it('should handle repository returning entities with different tenant IDs', async () => {
      // This shouldn't happen in real scenarios but testing defensive programming
      const differentTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Type from different tenant',
          tenantId: differentTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(differentTenantId, principal);

      // Service should still return the data as-is since it trusts the repository
      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Type from different tenant');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      incidentTypeRepo.getByTenantId.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(service.getIncidentTypes(validTenantId, principal)).rejects.toThrow(
        'Unexpected error',
      );

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getIncidentTypes(validTenantId, principal)).rejects.toThrow(
        'Auth service error',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
