import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { RetentionPolicyService } from '@app/services/retention-policy.service';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';

import type {
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
} from '@domain/entities/retention-policy.entity';

// Mock implementations
const mockRetentionPolicyRepository: IRetentionPolicyRepository = {
  create: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
  softDelete: vi.fn(),
  findByEventType: vi.fn(),
  findByService: vi.fn(),
  findDefaultPolicy: vi.fn(),
  setAsDefault: vi.fn(),
  findMany: vi.fn(),
  deactivate: vi.fn(),
  findApplicablePolicy: vi.fn(),
} as any;

const mockAuthClient: EventLogAuthorizationClient = {
  enforceEventRead: vi.fn(),
  enforceEventTypeManagement: vi.fn(),
  enforceAggregateAccess: vi.fn(),
  enforceRetentionPolicyRead: vi.fn(),
  enforceRetentionPolicyWrite: vi.fn(),
  enforcePIIAuditRead: vi.fn(),
  enforcePIIClassificationRead: vi.fn(),
  enforcePIIClassificationWrite: vi.fn(),
  enforceMessageProcessingRead: vi.fn(),
  enforceMessageProcessingWrite: vi.fn(),
} as any;

const mockPrincipal: Principal = {
  userId: { attributes: { value: 'user-123' } },
  tenantId: { attributes: { value: 'tenant-123' } },
} as any;

const mockTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

describe('RetentionPolicyService', () => {
  let service: RetentionPolicyService;

  beforeEach(() => {
    service = new RetentionPolicyService(mockRetentionPolicyRepository, mockAuthClient);
    vi.clearAllMocks();
  });

  describe('createPolicy', () => {
    it('should create a new retention policy when authorized', async () => {
      const request: CreateRetentionPolicyRequest = {
        tenantId: mockTenantId.attributes.value,
        policyName: 'Test Policy',
        description: 'Test policy description',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        autoDeleteEnabled: true,
        createdBy: 'user-123',
      };

      const expectedPolicy = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        tenantId: mockTenantId.attributes.value,
        policyName: 'Test Policy',
        description: 'Test policy description',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        isActive: true,
        autoDeleteEnabled: true,
        isDefault: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'user-123',
        updatedBy: 'user-123',
        isDeleted: false,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.create).mockResolvedValue(expectedPolicy);

      const result = await service.createPolicy(request, mockPrincipal, mockTenantId);

      expect(result).toEqual(expectedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        undefined,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: mockTenantId.attributes.value,
          policyName: 'Test Policy',
          createdBy: 'user-123',
        }),
      );
    });

    it('should throw error when not authorized', async () => {
      const request: CreateRetentionPolicyRequest = {
        tenantId: mockTenantId.attributes.value,
        policyName: 'Test Policy',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        autoDeleteEnabled: true,
        createdBy: 'user-123',
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockRejectedValue(
        new Error('Unauthorized'),
      );

      await expect(service.createPolicy(request, mockPrincipal, mockTenantId)).rejects.toThrow(
        'Unauthorized',
      );
    });
  });

  describe('getPolicyById', () => {
    it('should return policy when authorized and found', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';
      const expectedPolicy = {
        id: policyId,
        tenantId: mockTenantId.attributes.value,
        policyName: 'Test Policy',
        retentionPeriodDays: 365,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        isActive: true,
        autoDeleteEnabled: true,
        isDefault: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'user-123',
        updatedBy: 'user-123',
        isDeleted: false,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(expectedPolicy);

      const result = await service.getPolicyById(policyId, mockPrincipal, mockTenantId);

      expect(result).toEqual(expectedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyRead).toHaveBeenCalledWith(
        mockPrincipal,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(policyId, mockTenantId);
    });

    it('should return null when policy not found', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findById).mockResolvedValue(null);

      const result = await service.getPolicyById(policyId, mockPrincipal, mockTenantId);

      expect(result).toBeNull();
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(policyId, mockTenantId);
    });
  });

  describe('updatePolicy', () => {
    it('should update policy when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';
      const updateRequest: UpdateRetentionPolicyRequest = {
        policyName: 'Updated Policy',
        retentionPeriodDays: 180,
        updatedBy: 'user-123',
      };

      const updatedPolicy = {
        id: policyId,
        tenantId: mockTenantId.attributes.value,
        policyName: 'Updated Policy',
        retentionPeriodDays: 180,
        legalBasis: 'contract',
        appliesToEventTypes: ['user_action'],
        appliesToServices: ['identity-svc'],
        isActive: true,
        autoDeleteEnabled: true,
        isDefault: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'user-123',
        updatedBy: 'user-123',
        isDeleted: false,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.update).mockResolvedValue(updatedPolicy);

      const result = await service.updatePolicy(
        policyId,
        updateRequest,
        mockPrincipal,
        mockTenantId,
      );

      expect(result).toEqual(updatedPolicy);
      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        policyId,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.update).toHaveBeenCalledWith(
        policyId,
        expect.objectContaining({
          policyName: 'Updated Policy',
          retentionPeriodDays: 180,
          updatedBy: 'user-123',
        }),
        mockTenantId,
      );
    });
  });

  describe('setAsDefault', () => {
    it('should set policy as default when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.setAsDefault).mockResolvedValue(undefined);

      await service.setAsDefault(policyId, mockPrincipal, mockTenantId);

      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        policyId,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.setAsDefault).toHaveBeenCalledWith(
        policyId,
        mockTenantId,
        'user-123',
      );
    });
  });

  describe('deletePolicy', () => {
    it('should delete policy when authorized', async () => {
      const policyId = '123e4567-e89b-12d3-a456-426614174000';

      vi.mocked(mockAuthClient.enforceRetentionPolicyWrite).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.softDelete).mockResolvedValue(undefined);

      await service.deletePolicy(policyId, mockPrincipal, mockTenantId);

      expect(mockAuthClient.enforceRetentionPolicyWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        policyId,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.softDelete).toHaveBeenCalledWith(
        policyId,
        mockTenantId,
        'user-123',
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

      const expectedPolicies = {
        items: [
          {
            id: '123e4567-e89b-12d3-a456-426614174000',
            tenantId: mockTenantId.attributes.value,
            policyName: 'Test Policy',
            retentionPeriodDays: 365,
            legalBasis: 'contract',
            appliesToEventTypes: ['user_action'],
            appliesToServices: ['identity-svc'],
            isActive: true,
            autoDeleteEnabled: true,
            isDefault: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            createdBy: 'user-123',
            updatedBy: 'user-123',
            isDeleted: false,
          },
        ],
        totalCount: 1,
        hasNextPage: false,
      };

      vi.mocked(mockAuthClient.enforceRetentionPolicyRead).mockResolvedValue(undefined);
      vi.mocked(mockRetentionPolicyRepository.findMany).mockResolvedValue(expectedPolicies);

      const result = await service.getPolicies(criteria, mockPrincipal, mockTenantId);

      expect(result).toEqual(expectedPolicies);
      expect(mockAuthClient.enforceRetentionPolicyRead).toHaveBeenCalledWith(
        mockPrincipal,
        mockTenantId,
      );
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(criteria, mockTenantId);
    });
  });
});
