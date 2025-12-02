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
          limit: 10,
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
        data: mockPolicies,
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 1,
        },
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.data).toHaveLength(1);
      expect(result.pagination.totalCount).toBe(1);
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 10,
        }),
        testTenantId,
      );
    });

    it('should return empty result when no policies exist', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          limit: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.data).toHaveLength(0);
      expect(result.pagination.totalCount).toBe(0);
    });

    it('should handle cursor-based pagination correctly', async () => {
      // Arrange
      const cursor = 'eyJpZCI6IjEyMyJ9';
      const request: Request = {
        criteria: {
          limit: 5,
          cursor,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 5,
          hasMore: true,
          nextCursor: 'eyJpZCI6IjQ1NiJ9',
          totalCount: 15,
        },
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.pagination.limit).toBe(5);
      expect(result.pagination.hasMore).toBe(true);
      expect(result.pagination.nextCursor).toBe('eyJpZCI6IjQ1NiJ9');
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 5,
          cursor,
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
          limit: 10,
          policyName: 'GDPR',
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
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
          limit: 10,
          isActive: true,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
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
          limit: 10,
          isDefault: true,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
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
          limit: 10,
          policyName: 'Standard',
          isActive: true,
          isDefault: false,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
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
          limit: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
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
          limit: 10,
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
    it('should handle large limit sizes', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          limit: 1000,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 1000,
          hasMore: false,
          totalCount: 0,
        },
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.pagination.limit).toBe(1000);
    });

    it('should handle cursor with no more results', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          limit: 10,
          cursor: 'invalid-cursor',
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 10,
        },
      });

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.data).toHaveLength(0);
      expect(result.pagination.hasMore).toBe(false);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation by passing tenantId separately', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          limit: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(expect.any(Object), testTenantId);
    });

    it('should always use resolvedTenantId from context', async () => {
      // Arrange
      const request: Request = {
        criteria: {
          limit: 10,
        },
      };

      mockRetentionPolicyRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findMany).toHaveBeenCalledWith(expect.any(Object), testTenantId); // Should use resolvedTenantId from context
    });
  });
});
