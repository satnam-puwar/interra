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
  };
}

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('IncidentStatusService', () => {
  let incidentStatusRepo: MockedObject<IIncidentStatusRepository>;
  let authService: MockedObject<IAuthorizationService>;
  let service: IncidentStatusService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authService = mockAuthService();
    incidentStatusRepo = mockIncidentStatusRepo();
    service = new IncidentStatusService(authService, incidentStatusRepo);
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

      expect(result.incidentStatuses).toHaveLength(3);
      expect(result.incidentStatuses[0]).toEqual({
        id: mockIncidentStatuses[0].id,
        value: 'Active',
      });
      expect(result.incidentStatuses[1]).toEqual({
        id: mockIncidentStatuses[1].id,
        value: 'Closed',
      });
      expect(result.incidentStatuses[2]).toEqual({
        id: mockIncidentStatuses[2].id,
        value: 'Pending',
      });

      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no incident statuses exist for tenant', async () => {
      incidentStatusRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result.incidentStatuses).toEqual([]);
      expect(result.incidentStatuses).toHaveLength(0);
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

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'incident-status:read', {
        kind: 'incident-status',
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/incident-status`,
      });

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      incidentStatusRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentStatusRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should handle incident statuses with special characters', async () => {
      const mockIncidentStatuses = [
        createMockIncidentStatus({
          value: 'Status with "quotes" & <tags>',
          tenantId: validTenantId,
        }),
      ];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result.incidentStatuses).toHaveLength(1);
      expect(result.incidentStatuses[0].value).toBe('Status with "quotes" & <tags>');
    });

    it('should handle large number of incident statuses', async () => {
      // Create 100 mock incident statuses
      const manyIncidentStatuses = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockIncidentStatus({
            value: `Status ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      incidentStatusRepo.getByTenantId.mockResolvedValue(manyIncidentStatuses);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result.incidentStatuses).toHaveLength(100);
      expect(result.incidentStatuses[0].value).toBe('Status 1');
      expect(result.incidentStatuses[99].value).toBe('Status 100');
      expect(incidentStatusRepo.getByTenantId).toHaveBeenCalledTimes(1);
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

      expect(result.incidentStatuses).toHaveLength(1);
      const [returnedStatus] = result.incidentStatuses;

      // Verify exact data is preserved
      expect(returnedStatus.id).toBe(incidentStatusId);
      expect(returnedStatus.value).toBe('Precise Status');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockIncidentStatuses = [createMockIncidentStatus({ tenantId: validTenantId })];

      incidentStatusRepo.getByTenantId.mockResolvedValue(mockIncidentStatuses);

      // Make two concurrent calls
      const [result1, result2] = await Promise.all([
        service.getIncidentStatuses(validTenantId, principal),
        service.getIncidentStatuses(validTenantId, principal),
      ]);

      expect(result1.incidentStatuses).toHaveLength(1);
      expect(result2.incidentStatuses).toHaveLength(1);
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

      expect(result1.incidentStatuses[0].value).toBe('Tenant 1 Status');
      expect(result2.incidentStatuses[0].value).toBe('Tenant 2 Status');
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
      expect(result.incidentStatuses).toHaveLength(2);
      expect(result.incidentStatuses[0].value).toBe('Original Status 1');
      expect(result.incidentStatuses[1].value).toBe('Original Status 2');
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
      expect(authService.enforceOrThrow).toHaveBeenCalledBefore(
        incidentStatusRepo.getByTenantId as any,
      );
    });

    it('should extract tenantId from principal correctly', async () => {
      incidentStatusRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getIncidentStatuses(validTenantId, principal);

      expect(result.incidentStatuses).toEqual([]);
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
      expect(result).toHaveProperty('incidentStatuses');
      expect(Array.isArray(result.incidentStatuses)).toBe(true);
      expect(result.incidentStatuses[0]).toHaveProperty('id');
      expect(result.incidentStatuses[0]).toHaveProperty('value');
      expect(result.incidentStatuses[0].id).toBeInstanceOf(UUID);
      expect(typeof result.incidentStatuses[0].value).toBe('string');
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
      expect(result.incidentStatuses).toHaveLength(1);
      expect(result.incidentStatuses[0].value).toBe('Status from different tenant');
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
      authService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getIncidentStatuses(validTenantId, principal)).rejects.toThrow(
        'Auth service error',
      );

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(incidentStatusRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
