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
    description: 'Test Description',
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
  };
}

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('IncidentTypeService', () => {
  let incidentTypeRepo: MockedObject<IIncidentTypeRepository>;
  let authService: MockedObject<IAuthorizationService>;
  let service: IncidentTypeService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authService = mockAuthService();
    incidentTypeRepo = mockIncidentTypeRepo();
    service = new IncidentTypeService(authService, incidentTypeRepo);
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
          description: null,
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(3);
      expect(result.incidentTypes[0]).toEqual({
        id: mockIncidentTypes[0].id.attributes.value,
        value: 'Fire',
        description: 'Wildfire incident',
      });
      expect(result.incidentTypes[1]).toEqual({
        id: mockIncidentTypes[1].id.attributes.value,
        value: 'Flood',
        description: 'Flooding incident',
      });
      expect(result.incidentTypes[2]).toEqual({
        id: mockIncidentTypes[2].id.attributes.value,
        value: 'Earthquake',
        description: null,
      });

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId.attributes.value);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no incident types exist for tenant', async () => {
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toEqual([]);
      expect(result.incidentTypes).toHaveLength(0);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId.attributes.value);
    });

    it('should enforce authorization before fetching incident types', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Fire',
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident-type:read', {
        kind: 'incident-type',
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident-type`,
      });

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      incidentTypeRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(
        service.getIncidentTypes(validTenantId.attributes.value, principal),
      ).rejects.toThrow('Database connection failed');

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId.attributes.value);
    });

    it('should handle authorization failure', async () => {
      authService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        service.getIncidentTypes(validTenantId.attributes.value, principal),
      ).rejects.toThrow('Unauthorized');

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should return incident types with null descriptions', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Type With Description',
          description: 'This has a description',
          tenantId: validTenantId,
        }),
        createMockIncidentType({
          value: 'Type Without Description',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(2);
      expect(result.incidentTypes[0].description).toBe('This has a description');
      expect(result.incidentTypes[1].description).toBeNull();
    });

    it('should handle incident types with special characters', async () => {
      const mockIncidentTypes = [
        createMockIncidentType({
          value: 'Type with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          tenantId: validTenantId,
        }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(1);
      expect(result.incidentTypes[0].value).toBe('Type with "quotes" & <tags>');
      expect(result.incidentTypes[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of incident types', async () => {
      // Create 100 mock incident types
      const manyIncidentTypes = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockIncidentType({
            value: `Type ${index + 1}`,
            description: `Description ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      incidentTypeRepo.getByTenantId.mockResolvedValue(manyIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(100);
      expect(result.incidentTypes[0].value).toBe('Type 1');
      expect(result.incidentTypes[99].value).toBe('Type 100');
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(1);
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

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(1);
      const [returnedType] = result.incidentTypes;

      // Verify exact data is preserved
      expect(returnedType.id).toBe(incidentTypeId.attributes.value);
      expect(returnedType.value).toBe('Precise Type');
      expect(returnedType.description).toBe('Exact description');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockIncidentTypes = [createMockIncidentType({ tenantId: validTenantId })];

      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getIncidentTypes(validTenantId.attributes.value, principal),
        service.getIncidentTypes(validTenantId.attributes.value, principal),
      ]);

      expect(result1.incidentTypes).toHaveLength(1);
      expect(result2.incidentTypes).toHaveLength(1);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId.attributes.value);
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

      const result1 = await service.getIncidentTypes(tenant1Id.attributes.value, principal);
      const result2 = await service.getIncidentTypes(tenant2Id.attributes.value, principal);

      expect(result1.incidentTypes[0].value).toBe('Tenant 1 Type');
      expect(result2.incidentTypes[0].value).toBe('Tenant 2 Type');
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id.attributes.value);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id.attributes.value);
    });

    it('should not modify or transform the returned incident type entities', async () => {
      const originalIncidentTypes = [
        createMockIncidentType({ value: 'Original Type 1', tenantId: validTenantId }),
        createMockIncidentType({ value: 'Original Type 2', tenantId: validTenantId }),
      ];

      incidentTypeRepo.getByTenantId.mockResolvedValue(originalIncidentTypes);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      // Verify the service correctly transforms the entities to DTOs
      expect(result.incidentTypes).toHaveLength(2);
      expect(result.incidentTypes[0].value).toBe('Original Type 1');
      expect(result.incidentTypes[1].value).toBe('Original Type 2');
    });

    it('should handle empty string descriptions', async () => {
      const mockIncidentType = createMockIncidentType({
        value: 'Type with Empty Description',
        description: '',
        tenantId: validTenantId,
      });

      incidentTypeRepo.getByTenantId.mockResolvedValue([mockIncidentType]);

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      expect(result.incidentTypes).toHaveLength(1);
      expect(result.incidentTypes[0].description).toBe('');
    });

    it('should pass correct parameters to repository method', async () => {
      const tenantIdString = validTenantId.attributes.value;
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      await service.getIncidentTypes(tenantIdString, principal);

      // Verify exact parameters passed to repository method
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(tenantIdString);
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockIncidentTypes = [createMockIncidentType({ tenantId: validTenantId })];
      incidentTypeRepo.getByTenantId.mockResolvedValue(mockIncidentTypes);

      await service.getIncidentTypes(validTenantId.attributes.value, principal);

      // Authorization should be called before repository
      expect(authService.enforceOrThrow).toHaveBeenCalledBefore(
        incidentTypeRepo.getByTenantId as any,
      );
    });

    it('should handle malformed tenant ID parameter', async () => {
      // Test with empty string
      incidentTypeRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentTypes('', principal);

      expect(result.incidentTypes).toEqual([]);
      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith('');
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

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      // Verify the response structure is consistent
      expect(result).toHaveProperty('incidentTypes');
      expect(Array.isArray(result.incidentTypes)).toBe(true);
      expect(result.incidentTypes[0]).toHaveProperty('id');
      expect(result.incidentTypes[0]).toHaveProperty('value');
      expect(result.incidentTypes[0]).toHaveProperty('description');
      expect(typeof result.incidentTypes[0].id).toBe('string');
      expect(typeof result.incidentTypes[0].value).toBe('string');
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

      const result = await service.getIncidentTypes(validTenantId.attributes.value, principal);

      // Service should still return the data as-is since it trusts the repository
      expect(result.incidentTypes).toHaveLength(1);
      expect(result.incidentTypes[0].value).toBe('Type from different tenant');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      incidentTypeRepo.getByTenantId.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(
        service.getIncidentTypes(validTenantId.attributes.value, principal),
      ).rejects.toThrow('Unexpected error');

      expect(incidentTypeRepo.getByTenantId).toHaveBeenCalledWith(validTenantId.attributes.value);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(
        service.getIncidentTypes(validTenantId.attributes.value, principal),
      ).rejects.toThrow('Auth service error');

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentTypeRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
