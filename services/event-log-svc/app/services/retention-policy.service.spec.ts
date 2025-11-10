import { RetentionPolicyService } from '@app/services/retention-policy.service';
import type {
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
} from '@domain/entities/retention-policy.entity';
import { RetentionPolicy as RetentionPolicyEntity } from '@domain/entities/retention-policy.entity';
import type { IEventLogAuthorizationClient } from '@domain/interfaces';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAuthorizationClient,
  createMockPrincipal,
  createMockRetentionPolicyRepository,
  tenant1Id,
  user1Id,
} from 'tests/fixtures';
import { beforeEach, describe, expect, it, type MockedObject, vi } from 'vitest';

describe('RetentionPolicyService', () => {
  let service: RetentionPolicyService;
  let mockAuthClient: MockedObject<IEventLogAuthorizationClient>;
  let mockRetentionPolicyRepository: MockedObject<IRetentionPolicyRepository>;
  let mockPrincipal: Principal;

  beforeEach(() => {
    mockPrincipal = createMockPrincipal();
    mockRetentionPolicyRepository = createMockRetentionPolicyRepository();
    mockAuthClient = createMockAuthorizationClient();
    service = new RetentionPolicyService(mockRetentionPolicyRepository, mockAuthClient);
    vi.clearAllMocks();
  });

  describe('createPolicy', () => {
    it('should create a new retention policy when authorized', async () => {
      const request: CreateRetentionPolicyRequest = {
        policyName: 'Test Policy',
        description: 'Test policy description',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        autoDeleteEnabled: true,
      };

      const expectedPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Test Policy',
          description: 'Test policy description',
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: ['user_action'],
          appliesToServices: ['identity-svc'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.save).mockResolvedValue(expectedPolicy);

      const result = await service.createPolicy(request, mockPrincipal, tenant1Id);

      expect(result).toEqual(expectedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        undefined,
        tenant1Id,
      );
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            policyName: 'Test Policy',
            tenantId: tenant1Id,
          }),
        }),
        mockPrincipal,
      );
    });

    it('should throw error when not authorized', async () => {
      const request: CreateRetentionPolicyRequest = {
        policyName: 'Test Policy',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        autoDeleteEnabled: true,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockRejectedValue(new Error('Unauthorized'));

      await expect(service.createPolicy(request, mockPrincipal, tenant1Id)).rejects.toThrow('Unauthorized');
    });
  });

  describe('getPolicyById', () => {
    it('should return policy when authorized and found', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';
      const expectedPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Test Policy',
          description: null,
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: ['user_action'],
          appliesToServices: ['identity-svc'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID(policyId),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(expectedPolicy);

      const result = await service.getPolicyById(policyId, mockPrincipal, tenant1Id);

      expect(result).toEqual(expectedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyRead).toHaveBeenCalledWith(mockPrincipal, tenant1Id);
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(new UUID(policyId), tenant1Id);
    });

    it('should return null when policy not found', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(null);

      const result = await service.getPolicyById(policyId, mockPrincipal, tenant1Id);

      expect(result).toBeNull();
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(new UUID(policyId), tenant1Id);
    });
  });

  describe('updatePolicy', () => {
    it('should update policy when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';
      const updateRequest: UpdateRetentionPolicyRequest = {
        policyName: 'Updated Policy',
        retentionPeriodDays: 180,
      };

      const existingPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Original Policy',
          description: null,
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: ['user_action'],
          appliesToServices: ['identity-svc'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID(policyId),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      const updatedPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Updated Policy',
          description: null,
          retentionPeriodDays: 180,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: ['user_action'],
          appliesToServices: ['identity-svc'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID(policyId),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(existingPolicy);
      vi.mocked(mockRetentionPolicyRepository.save).mockResolvedValue(updatedPolicy);

      const result = await service.updatePolicy(policyId, updateRequest, mockPrincipal, tenant1Id);

      expect(result).toEqual(updatedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        policyId,
        tenant1Id,
      );
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(new UUID(policyId), tenant1Id);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            policyName: 'Updated Policy',
            retentionPeriodDays: 180,
          }),
        }),
        mockPrincipal,
      );
    });
  });

  describe('setAsDefault', () => {
    it('should set policy as default when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      const existingPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Test Policy',
          description: null,
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: null,
          appliesToServices: null,
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID(policyId),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(existingPolicy);
      vi.mocked(mockRetentionPolicyRepository.save).mockResolvedValue(existingPolicy);

      await service.setAsDefault(policyId, mockPrincipal, tenant1Id);

      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        policyId,
        tenant1Id,
      );
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(new UUID(policyId), tenant1Id);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            isDefault: true,
          }),
        }),
        mockPrincipal,
      );
    });
  });

  describe('deletePolicy', () => {
    it('should delete (deactivate) policy when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      const existingPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Test Policy',
          description: null,
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: null,
          appliesToServices: null,
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID(policyId),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(existingPolicy);
      vi.mocked(mockRetentionPolicyRepository.save).mockResolvedValue(existingPolicy);

      await service.deletePolicy(policyId, mockPrincipal, tenant1Id);

      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        policyId,
        tenant1Id,
      );
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(new UUID(policyId), tenant1Id);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            isActive: false,
          }),
        }),
        mockPrincipal,
      );
    });
  });

  describe('getPolicies', () => {
    it('should return paginated policies when authorized', async () => {
      const criteria = {
        limit: 10,
        offset: 0,
        policyName: 'Test',
      };

      const mockPolicy = RetentionPolicyEntity.create(
        {
          tenantId: tenant1Id,
          policyName: 'Test Policy',
          description: null,
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: null,
          legalBasis: 'contract',
          appliesToEventTypes: ['user_action'],
          appliesToServices: ['identity-svc'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: user1Id,
          updatedBy: user1Id,
          isDeleted: false,
        },
      );

      const expectedPolicies = {
        items: [mockPolicy],
        totalCount: 1,
        hasNextPage: false,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findMany).mockResolvedValue(expectedPolicies);

      const result = await service.getPolicies(criteria, mockPrincipal, tenant1Id);

      expect(result).toEqual(expectedPolicies);
      expect(mockAuthClient.enforceRetentionPolicyRead).toHaveBeenCalledWith(mockPrincipal, tenant1Id);
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(expect.objectContaining(criteria), tenant1Id);
    });
  });
});
