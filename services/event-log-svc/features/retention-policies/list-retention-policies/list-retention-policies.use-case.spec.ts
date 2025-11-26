import { RetentionPolicy } from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import {
  buildMockedContext,
  createMockAuthorizationService,
  createMockPrincipal,
  createMockRetentionPolicyRepository,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListRetentionPolicies, type Deps, type Request } from './list-retention-policies.use-case';

describe('ListRetentionPolicies Use Case', () => {
  let useCase: ListRetentionPolicies;
  let mockRetentionPolicyRepository: MockedObject<IRetentionPolicyRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

  beforeEach(() => {
    vi.clearAllMocks();

    mockRetentionPolicyRepository = createMockRetentionPolicyRepository();
    mockAuthorizationService = createMockAuthorizationService();

    mockPrincipal = createMockPrincipal({
      userId: testUserId,
      tenantId: testTenantId,
    });

    mockCtx = buildMockedContext({
      principal: mockPrincipal,
      resolvedTenantId: testTenantId,
    });

    const deps: Deps = {
      retentionPolicyRepository: mockRetentionPolicyRepository,
      authorizationService: mockAuthorizationService,
    };

    useCase = new ListRetentionPolicies(deps);
  });

  describe('Basic Query Functionality', () => {
    it('should list retention policies with default criteria', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      const mockPolicies = [
        RetentionPolicy.create(
          {
            tenantId: testTenantId,
            policyName: 'Policy 1',
            description: null,
            retentionPeriodDays: 90,
            piiRetentionPeriodDays: null,
            legalBasis: null,
            appliesToServices: null,
            appliesToEventTypes: null,
            autoDeleteEnabled: false,
            isDefault: false,
            isActive: true,
          },
          {
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        ),
      ];

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: mockPolicies,
        total: 1,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.result.items).toHaveLength(1);
      expect(result.result.total).toBe(1);
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          pageSize: 10,
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should return empty result when no policies exist', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.result.items).toHaveLength(0);
      expect(result.result.total).toBe(0);
    });

    it('should handle pagination correctly', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 2,
          pageSize: 5,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 15,
        page: 2,
        pageSize: 5,
        totalPages: 3,
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.result.page).toBe(2);
      expect(result.result.pageSize).toBe(5);
      expect(result.result.totalPages).toBe(3);
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          pageSize: 5,
        }),
        testTenantId,
      );
    });
  });

  describe('Filtering', () => {
    it('should filter by policy name', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
          policyName: 'GDPR',
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          policyName: 'GDPR',
        }),
        testTenantId,
      );
    });

    it('should filter by isActive flag', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
          isActive: true,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          isActive: true,
        }),
        testTenantId,
      );
    });

    it('should filter by isDefault flag', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
          isDefault: true,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          isDefault: true,
        }),
        testTenantId,
      );
    });

    it('should filter by multiple criteria', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
          policyName: 'Standard',
          isActive: true,
          isDefault: false,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          policyName: 'Standard',
          isActive: true,
          isDefault: false,
        }),
        testTenantId,
      );
    });
  });

  describe('Authorization Checks', () => {
    it('should enforce retention policy read authorization', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
        {
          kind: 'retention-policy',
          uri: `tenant/${testTenantId.attributes.value}/retention-policy/`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        },
        'fine',
      );
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to read retention policies'),
      );

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockRetentionPolicyRepository.findMany).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle large page sizes', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 1000,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 1000,
        totalPages: 0,
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.result.pageSize).toBe(1000);
    });

    it('should handle page number beyond available pages', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 999,
          pageSize: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 10,
        page: 999,
        pageSize: 10,
        totalPages: 1,
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.result.items).toHaveLength(0);
      expect(result.result.page).toBe(999);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation by adding tenantId to criteria', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should override any tenantId in criteria with resolvedTenantId', async () => {
      // Arrange
      const differentTenantId = new UUID('99999999-9999-9999-9999-999999999999');
      const request: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
          tenantId: differentTenantId, // This should be overridden
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId, // Should use resolvedTenantId, not the one in request
        }),
        testTenantId,
      );
    });
  });
});
