import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { IncidentStatusService } from './incident-status.service';
import { IncidentStatus } from '@domain/entities';
import type { IncidentStatusAttributes } from '@domain/entities/incident-status';
import type { IIncidentStatusRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockIncidentStatus(
  overrides: Partial<
    IncidentStatusAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }
  > = {},
): IncidentStatus {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const incidentStatusId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: IncidentStatusAttributes = {
    tenantId,
    value: 'Test Incident Status',
    active: true,
    ...attributeOverrides,
  };

  return new IncidentStatus(attributes, {
    id: incidentStatusId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

// Helper function to create mock IncidentStatusRepository
function mockIncidentStatusRepo(): MockedObject<IIncidentStatusRepository> {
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

describe('IncidentStatusService', () => {
  let incidentStatusRepo: MockedObject<IIncidentStatusRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let service: IncidentStatusService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    incidentStatusRepo = mockIncidentStatusRepo();
    service = new IncidentStatusService(authzService, incidentStatusRepo);
  });

  describe('getIncidentStatuses', () => {
    it('should return all incident statuses for a tenant successfully', async () => {
      const mockIncidentStatuses = [
        createMockIncidentStatus({
          value: 'Active',
          tenantId: validTenantId,
        }),
        createMockIncidentStatus({
          value: 'Closed',
          tenantId: validTenantId,
        }),
        createMockIncidentStatus({
          value: 'Pending',
          tenantId: validTenantId,
        }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result).toHaveLength(3);
      expect(result).toEqual(mockIncidentStatuses);

      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no incident statuses exist for tenant', async () => {
      incidentStatusRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should enforce authorization before fetching incident statuses', async () => {
      const mockIncidentStatuses = [
        createMockIncidentStatus({
          value: 'Active',
          tenantId: validTenantId,
        }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      await service.getIncidentStatuses(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident-status:read', {
        kind: 'incident-status',
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident-status`,
      });

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      incidentStatusRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentStatusRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should preserve exact incident status data', async () => {
      const incidentStatusId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockIncidentStatus = createMockIncidentStatus({
        id: incidentStatusId,
        value: 'Precise Status',
        tenantId: validTenantId,
      });

      incidentStatusRepo.getByTenantId.mockResolvedValue([mockIncidentStatus]);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result).toHaveLength(1);
      const [returnedStatus] = result;

      // Verify exact data is preserved
      expect(returnedStatus.id).toBe(incidentStatusId);
      expect(returnedStatus.attributes.value).toBe('Precise Status');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockIncidentStatuses = [createMockIncidentStatus({ tenantId: validTenantId })];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getIncidentStatuses(validTenantId, principal),
        service.getIncidentStatuses(validTenantId, principal),
      ]);

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const tenant1Statuses = [
        createMockIncidentStatus({ tenantId: tenant1Id, value: 'Tenant 1 Status' }),
      ];
      const tenant2Statuses = [
        createMockIncidentStatus({ tenantId: tenant2Id, value: 'Tenant 2 Status' }),
      ];

      incidentStatusRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Statuses)
        .mockResolvedValueOnce(tenant2Statuses);

      const principal1 = { ...principal, tenantId: tenant1Id };
      const principal2 = { ...principal, tenantId: tenant2Id };

      const result1 = await service.getIncidentStatuses(tenant1Id, principal1);
      const result2 = await service.getIncidentStatuses(tenant2Id, principal2);

      expect(result1[0].attributes.value).toBe('Tenant 1 Status');
      expect(result2[0].attributes.value).toBe('Tenant 2 Status');
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id);
    });

    it('should not modify or transform the returned incident status entities', async () => {
      const originalIncidentStatuses = [
        createMockIncidentStatus({ value: 'Original Status 1', tenantId: validTenantId }),
        createMockIncidentStatus({ value: 'Original Status 2', tenantId: validTenantId }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(originalIncidentStatuses);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      // Verify the service correctly transforms the entities to DTOs
      expect(result).toHaveLength(2);
      expect(result[0].attributes.value).toBe('Original Status 1');
      expect(result[1].attributes.value).toBe('Original Status 2');
    });

    it('should pass correct parameters to repository method', async () => {
      incidentStatusRepo.getByTenantId.mockResolvedValue([]);

      await service.getIncidentStatuses(validTenantId, principal);

      // Verify exact parameters passed to repository method
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(1);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockIncidentStatuses = [createMockIncidentStatus({ tenantId: validTenantId })];
      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      await service.getIncidentStatuses(validTenantId, principal);

      // Authorization should be called before repository
      expect(authzService.enforceOrThrow).toHaveBeenCalledBefore(
        incidentStatusRepo.getByTenantId as any,
      );
    });

    it('should extract tenantId from principal correctly', async () => {
      incidentStatusRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result).toEqual([]);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should return consistent data structure', async () => {
      const mockIncidentStatuses = [
        createMockIncidentStatus({
          value: 'Consistent Status',
          tenantId: validTenantId,
        }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      // Verify the response structure is consistent
      expect(Array.isArray(result)).toBe(true);
      expect(result[0]).toHaveProperty('id');
      expect(result[0].attributes).toHaveProperty('value');
      expect(result[0].id).toBeInstanceOf(UUID);
      expect(typeof result[0].attributes.value).toBe('string');
    });

    it('should handle repository returning entities with different tenant IDs', async () => {
      // This shouldn't happen in real scenarios but testing defensive programming
      const differentTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockIncidentStatuses = [
        createMockIncidentStatus({
          value: 'Status from different tenant',
          tenantId: differentTenantId,
        }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      const result = await service.getIncidentStatuses(differentTenantId, principal);

      // Service should still return the data as-is since it trusts the repository
      expect(result).toHaveLength(1);
      expect(result[0].attributes.value).toBe('Status from different tenant');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      incidentStatusRepo.getByTenantId.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Unexpected error',
      );

      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Auth service error',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentStatusRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
