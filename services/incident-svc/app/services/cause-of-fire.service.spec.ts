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
    description: 'Test Description',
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

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('CauseOfFireService', () => {
  let causeOfFireRepo: MockedObject<ICauseOfFireRepository>;
  let authService: MockedObject<IAuthorizationService>;
  let service: CauseOfFireService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authService = mockAuthService();
    causeOfFireRepo = mockCauseOfFireRepo();
    service = new CauseOfFireService(authService, causeOfFireRepo);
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
          description: null,
          active: true,
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toHaveLength(3);
      expect(result.causeOfFires[0]).toEqual({
        id: mockCauseOfFires[0].id,
        value: 'Lightning',
        description: 'Fire caused by lightning strike',
        active: true,
      });
      expect(result.causeOfFires[1]).toEqual({
        id: mockCauseOfFires[1].id,
        value: 'Arson',
        description: 'Intentionally set fire',
        active: true,
      });
      expect(result.causeOfFires[2]).toEqual({
        id: mockCauseOfFires[2].id,
        value: 'Equipment',
        description: null,
        active: true,
      });

      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no cause of fires exist for tenant', async () => {
      causeOfFireRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toEqual([]);
      expect(result.causeOfFires).toHaveLength(0);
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

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'cause-of-fire:read', {
        kind: 'cause-of-fire',
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/cause-of-fire`,
      });

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      causeOfFireRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(causeOfFireRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should return cause of fires with null descriptions', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Cause With Description',
          description: 'This has a description',
          tenantId: validTenantId,
        }),
        createMockCauseOfFire({
          value: 'Cause Without Description',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toHaveLength(2);
      expect(result.causeOfFires[0].description).toBe('This has a description');
      expect(result.causeOfFires[1].description).toBeNull();
    });

    it('should return only active cause of fires', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Active Cause',
          active: true,
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toHaveLength(1);
      expect(result.causeOfFires[0].active).toBe(true);
    });

    it('should handle cause of fires with special characters', async () => {
      const mockCauseOfFires = [
        createMockCauseOfFire({
          value: 'Cause with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          tenantId: validTenantId,
        }),
      ];

      causeOfFireRepo.getByTenantId.mockResolvedValue(mockCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toHaveLength(1);
      expect(result.causeOfFires[0].value).toBe('Cause with "quotes" & <tags>');
      expect(result.causeOfFires[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of cause of fires', async () => {
      const manyCauseOfFires = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockCauseOfFire({
            value: `Cause ${index + 1}`,
            description: `Description ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      causeOfFireRepo.getByTenantId.mockResolvedValue(manyCauseOfFires);

      const result = await service.getCauseOfFires(validTenantId, principal);

      expect(result.causeOfFires).toHaveLength(100);
      expect(result.causeOfFires[0].value).toBe('Cause 1');
      expect(result.causeOfFires[99].value).toBe('Cause 100');
      expect(causeOfFireRepo.getByTenantId).toHaveBeenCalledTimes(1);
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

      expect(result.causeOfFires).toHaveLength(1);
      const [returnedCauseOfFire] = result.causeOfFires;

      expect(returnedCauseOfFire.id).toBe(causeOfFireId);
      expect(returnedCauseOfFire.value).toBe('Precise Cause');
      expect(returnedCauseOfFire.description).toBe('Exact description');
      expect(returnedCauseOfFire.active).toBe(true);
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

      expect(result1.causeOfFires).toHaveLength(1);
      expect(result2.causeOfFires).toHaveLength(1);
      expect(result3.causeOfFires).toHaveLength(1);

      expect(result1.causeOfFires[0].value).toBe('Concurrent Test Cause');
      expect(result2.causeOfFires[0].value).toBe('Concurrent Test Cause');
      expect(result3.causeOfFires[0].value).toBe('Concurrent Test Cause');
    });

    it('should call authorization before repository', async () => {
      const executionOrder: string[] = [];

      authService.enforceOrThrow.mockImplementation(async () => {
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
      authService.enforceOrThrow.mockRejectedValue(new Error('Forbidden'));

      await expect(service.getCauseOfFires(validTenantId, principal)).rejects.toThrow('Forbidden');

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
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

      expect(result1.causeOfFires[0].value).toBe('Tenant 1 Cause');
      expect(result2.causeOfFires[0].value).toBe('Tenant 2 Cause');
    });
  });
});
