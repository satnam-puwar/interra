import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CountyService } from './county.service';
import { County } from '@domain/entities';
import type { CountyAttributes } from '@domain/entities/county';
import type { ICountyRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockCounty(
  overrides: Partial<CountyAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }> = {},
): County {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const countyId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const stateId = attributeOverrides.stateId ?? new UUID();

  const attributes: CountyAttributes = {
    stateId,
    fipsCounty: '001',
    fipsCode: '01001',
    name: 'Test County',
    ...attributeOverrides,
  };

  return new County(attributes, {
    id: countyId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

function mockCountyRepo(): MockedObject<ICountyRepository> {
  return {
    getAll: vi.fn(),
  };
}

function mockAuthService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('CountyService', () => {
  let countyRepo: MockedObject<ICountyRepository>;
  let authService: MockedObject<IAuthorizationService>;
  let service: CountyService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');
  const validStateId = new UUID('550e8400-e29b-41d4-a716-446655440010');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authService = mockAuthService();
    countyRepo = mockCountyRepo();
    service = new CountyService(authService, countyRepo);
  });

  describe('getCounties', () => {
    it('should return all counties successfully', async () => {
      const mockCounties = [
        createMockCounty({
          name: 'Autauga County',
          fipsCounty: '001',
          fipsCode: '01001',
          stateId: validStateId,
        }),
        createMockCounty({
          name: 'Baldwin County',
          fipsCounty: '003',
          fipsCode: '01003',
          stateId: validStateId,
        }),
        createMockCounty({
          name: 'Barbour County',
          fipsCounty: '005',
          fipsCode: '01005',
          stateId: validStateId,
        }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(3);
      expect(result.counties[0]).toEqual({
        id: mockCounties[0].id,
        stateId: validStateId,
        fipsCounty: '001',
        fipsCode: '01001',
        name: 'Autauga County',
      });
      expect(result.counties[1]).toEqual({
        id: mockCounties[1].id,
        stateId: validStateId,
        fipsCounty: '003',
        fipsCode: '01003',
        name: 'Baldwin County',
      });
      expect(result.counties[2]).toEqual({
        id: mockCounties[2].id,
        stateId: validStateId,
        fipsCounty: '005',
        fipsCode: '01005',
        name: 'Barbour County',
      });

      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no counties exist', async () => {
      countyRepo.getAll.mockResolvedValue([]);

      const result = await service.getCounties(principal);

      expect(result.counties).toEqual([]);
      expect(result.counties).toHaveLength(0);
      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
    });

    it('should enforce authorization before fetching counties', async () => {
      const mockCounties = [
        createMockCounty({
          name: 'Test County',
          stateId: validStateId,
        }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      await service.getCounties(principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(principal, 'county:read', {
        kind: 'county',
        tenant: validTenantId.attributes.value,
        service: 'incident-svc',
        uri: `county`,
      });

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      countyRepo.getAll.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getCounties(principal)).rejects.toThrow('Database connection failed');

      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
    });

    it('should handle authorization failure', async () => {
      authService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getCounties(principal)).rejects.toThrow('Unauthorized');

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(countyRepo.getAll).not.toHaveBeenCalled();
    });

    it('should handle counties with special characters', async () => {
      const mockCounties = [
        createMockCounty({
          name: 'O\'Brien County & "Special" <County>',
          fipsCounty: '141',
          fipsCode: '19141',
          stateId: validStateId,
        }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(1);
      expect(result.counties[0].name).toBe('O\'Brien County & "Special" <County>');
    });

    it('should handle large number of counties', async () => {
      const manyCounties = Array(3234)
        .fill(null)
        .map((_, index) =>
          createMockCounty({
            name: `County ${index + 1}`,
            fipsCounty: index.toString().padStart(3, '0'),
            fipsCode: `01${index.toString().padStart(3, '0')}`,
            stateId: validStateId,
          }),
        );

      countyRepo.getAll.mockResolvedValue(manyCounties);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(3234);
      expect(result.counties[0].name).toBe('County 1');
      expect(result.counties[3233].name).toBe('County 3234');
      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
    });

    it('should preserve exact county data', async () => {
      const countyId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockCounty = createMockCounty({
        id: countyId,
        name: 'Precise County',
        fipsCounty: '123',
        fipsCode: '01123',
        stateId: validStateId,
      });

      countyRepo.getAll.mockResolvedValue([mockCounty]);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(1);
      const [returnedCounty] = result.counties;

      expect(returnedCounty.id).toBe(countyId);
      expect(returnedCounty.name).toBe('Precise County');
      expect(returnedCounty.fipsCounty).toBe('123');
      expect(returnedCounty.fipsCode).toBe('01123');
      expect(returnedCounty.stateId).toBe(validStateId);
    });

    it('should handle concurrent calls', async () => {
      const mockCounties = [createMockCounty({ stateId: validStateId })];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const [result1, result2] = await Promise.all([
        service.getCounties(principal),
        service.getCounties(principal),
      ]);

      expect(result1.counties).toHaveLength(1);
      expect(result2.counties).toHaveLength(1);
      expect(countyRepo.getAll).toHaveBeenCalledTimes(2);
    });

    it('should return same counties for different tenants (global data)', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const mockCounties = [
        createMockCounty({ name: 'Global County 1', stateId: validStateId }),
        createMockCounty({ name: 'Global County 2', stateId: validStateId }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const principal1 = { ...principal, tenantId: tenant1Id };
      const principal2 = { ...principal, tenantId: tenant2Id };

      const result1 = await service.getCounties(principal1);
      const result2 = await service.getCounties(principal2);

      expect(result1.counties[0].name).toBe('Global County 1');
      expect(result2.counties[0].name).toBe('Global County 1');
      expect(result1.counties).toEqual(result2.counties);
      expect(countyRepo.getAll).toHaveBeenCalledTimes(2);
    });

    it('should not modify or transform the returned county entities', async () => {
      const originalCounties = [
        createMockCounty({ name: 'Original County 1', stateId: validStateId }),
        createMockCounty({ name: 'Original County 2', stateId: validStateId }),
      ];

      countyRepo.getAll.mockResolvedValue(originalCounties);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(2);
      expect(result.counties[0].name).toBe('Original County 1');
      expect(result.counties[1].name).toBe('Original County 2');
    });

    it('should pass correct parameters to repository method', async () => {
      countyRepo.getAll.mockResolvedValue([]);

      await service.getCounties(principal);

      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
      expect(countyRepo.getAll).toHaveBeenCalledWith();
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockCounties = [createMockCounty({ stateId: validStateId })];
      countyRepo.getAll.mockResolvedValue(mockCounties);

      await service.getCounties(principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledBefore(countyRepo.getAll as any);
    });

    it('should use principal tenantId for authorization', async () => {
      countyRepo.getAll.mockResolvedValue([]);

      await service.getCounties(principal);

      expect(authService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'county:read',
        expect.objectContaining({
          tenant: validTenantId.attributes.value,
        }),
      );
    });

    it('should return consistent data structure', async () => {
      const mockCounties = [
        createMockCounty({
          name: 'Consistent County',
          fipsCounty: '001',
          fipsCode: '01001',
          stateId: validStateId,
        }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const result = await service.getCounties(principal);

      expect(result).toHaveProperty('counties');
      expect(Array.isArray(result.counties)).toBe(true);
      expect(result.counties[0]).toHaveProperty('id');
      expect(result.counties[0]).toHaveProperty('stateId');
      expect(result.counties[0]).toHaveProperty('fipsCounty');
      expect(result.counties[0]).toHaveProperty('fipsCode');
      expect(result.counties[0]).toHaveProperty('name');
      expect(result.counties[0].id).toBeInstanceOf(UUID);
      expect(result.counties[0].stateId).toBeInstanceOf(UUID);
      expect(typeof result.counties[0].fipsCounty).toBe('string');
      expect(typeof result.counties[0].fipsCode).toBe('string');
      expect(typeof result.counties[0].name).toBe('string');
    });

    it('should handle counties from multiple states', async () => {
      const stateId1 = new UUID('550e8400-e29b-41d4-a716-446655440010');
      const stateId2 = new UUID('550e8400-e29b-41d4-a716-446655440011');

      const mockCounties = [
        createMockCounty({
          name: 'State 1 County',
          stateId: stateId1,
          fipsCounty: '001',
          fipsCode: '01001',
        }),
        createMockCounty({
          name: 'State 2 County',
          stateId: stateId2,
          fipsCounty: '001',
          fipsCode: '02001',
        }),
      ];

      countyRepo.getAll.mockResolvedValue(mockCounties);

      const result = await service.getCounties(principal);

      expect(result.counties).toHaveLength(2);
      expect(result.counties[0].stateId.attributes.value).toBe(stateId1.attributes.value);
      expect(result.counties[1].stateId.attributes.value).toBe(stateId2.attributes.value);
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      countyRepo.getAll.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(service.getCounties(principal)).rejects.toThrow('Unexpected error');

      expect(countyRepo.getAll).toHaveBeenCalledTimes(1);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getCounties(principal)).rejects.toThrow('Auth service error');

      expect(authService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(countyRepo.getAll).not.toHaveBeenCalled();
    });
  });
});
