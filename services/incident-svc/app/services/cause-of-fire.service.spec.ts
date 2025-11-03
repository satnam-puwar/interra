import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CauseOfFireService } from './cause-of-fire.service';
import { CauseOfFire } from '@domain/entities';
import type { CauseOfFireAttributes } from '@domain/entities/cause-of-fire';
import type { ICauseOfFireRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockCauseOfFire(
  overrides: Partial<
    CauseOfFireAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }
  > = {},
): CauseOfFire {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const causeOfFireId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: CauseOfFireAttributes = {
    tenantId,
    value: 'Test Cause',
    active: true,
    ...attributeOverrides,
  };

  return new CauseOfFire(attributes, {
    id: causeOfFireId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

function mockCauseOfFireRepo(): MockedObject<ICauseOfFireRepository> {
  return {
    getByTenantId: vi.fn(),
  };
}

function mockAuthzService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('CauseOfFireService', () => {
  let causeOfFireRepo: MockedObject<ICauseOfFireRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let service: CauseOfFireService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    causeOfFireRepo = mockCauseOfFireRepo();
    service = new CauseOfFireService(authzService, causeOfFireRepo);
  });

  describe('getCauseOfFires', () => {
    it('should return all cause of fires for a tenant successfully', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Lightning',
          description: 'Fire caused by lightning strike',
          active: true,
          tenantId: validTenantId,
        }),
        createMockCauseOfFire({
          value: 'Arson',
          description: 'Intentionally set fire',
          active: true,
          tenantId: validTenantId,
        }),
        createMockCauseOfFire({
          value: 'Equipment',
          active: true,
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result).toHaveLength(3);
      expect(result).toEqual(mockCauseOfFires);

      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no cause of fires exist for tenant', async () => {
      causeOfFireRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should enforce authorization before fetching cause of fires', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Test Cause',
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      await service.getCauseOfFires(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'cause-of-fire:read', {
        kind: 'cause-of-fire',
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/cause-of-fire`,
      });

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      causeOfFireRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(causeOfFireRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should preserve exact cause of fire data', async () => {
      const causeOfFireId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockCauseOfFire = createMockCauseOfFire({
        id: causeOfFireId,
        value: 'Precise Cause',
        description: 'Exact description',
        active: true,
        tenantId: validTenantId,
      });

      causeOfFireRepo.getByTenantId.mockResolvedValue([mockCauseOfFire]);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result).toHaveLength(1);
      const [returnedCauseOfFire] = result;

      expect(returnedCauseOfFire.id).toBe(causeOfFireId);
      expect(returnedCauseOfFire.attributes.value).toBe('Precise Cause');
      expect(returnedCauseOfFire.attributes.description).toBe('Exact description');
      expect(returnedCauseOfFire.attributes.active).toBe(true);
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Concurrent Test Cause',
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const [result1, result2, result3] = await Promise.all([
        service.getCauseOfFires(validTenantId, principal),
        service.getCauseOfFires(validTenantId, principal),
        service.getCauseOfFires(validTenantId, principal),
      ]);

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result3).toHaveLength(1);

      expect(result1[0].attributes.value).toBe('Concurrent Test Cause');
      expect(result2[0].attributes.value).toBe('Concurrent Test Cause');
      expect(result3[0].attributes.value).toBe('Concurrent Test Cause');
    });

    it('should call authorization before repository', async () => {
      const executionOrder: string[] = [];

      authzService.enforceOrThrow.mockImplementation(async () => {
        executionOrder.push('auth');
        return Promise.resolve();
      });

      causeOfFireRepo.getByTenantId.mockImplementation(async () => {
        executionOrder.push('repo');
        return Promise.resolve([]);
      });

      await service.getCauseOfFires(validTenantId, principal);

      expect(executionOrder).toEqual(['auth', 'repo']);
    });

    it('should not call repository if authorization fails', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Forbidden'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow('Forbidden');

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(causeOfFireRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should handle different tenant IDs correctly', async () => {
      const tenant1 = new UUID('550e8400-e29b-41d4-a716-111111111111');
      const tenant2 = new UUID('550e8400-e29b-41d4-a716-222222222222');

      const principal1: Principal = {
        authenticated: true,
        userId: validUserId,
        tenantId: tenant1,
      };

      const principal2: Principal = {
        authenticated: true,
        userId: validUserId,
        tenantId: tenant2,
      };

      const mockCauseOfFires1 = [
        createMockCauseOfFire({
          value: 'Tenant 1 Cause',
          tenantId: tenant1,
        }),
      ];

      const mockCauseOfFires2 = [
        createMockCauseOfFire({
          value: 'Tenant 2 Cause',
          tenantId: tenant2,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockImplementation(async (tenantId: UUID) => {
        if (tenantId === tenant1) return Promise.resolve(mockCauseOfFires1);
        if (tenantId === tenant2) return Promise.resolve(mockCauseOfFires2);
        return Promise.resolve([]);
      });

      const result1 = await service.getCauseOfFires(tenant1, principal1);
      const result2 = await service.getCauseOfFires(tenant2, principal2);

      expect(result1[0].attributes.value).toBe('Tenant 1 Cause');
      expect(result2[0].attributes.value).toBe('Tenant 2 Cause');
    });
  });
});
