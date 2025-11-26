import { RetentionPolicy } from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError, NotFoundError } from '@intterra/errors';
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
import { UpdateRetentionPolicy, type Deps, type Request } from './update-retention-policy.use-case';

describe('UpdateRetentionPolicy Use Case', () => {
  let useCase: UpdateRetentionPolicy;
  let mockRetentionPolicyRepository: MockedObject<IRetentionPolicyRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const testPolicyId = new UUID('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22');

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

    useCase = new UpdateRetentionPolicy(deps);
  });

  describe('Basic Update Functionality', () => {
    it('should update retention policy name', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Old Name',
          description: 'Original description',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        policyName: 'New Name',
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
      expect(result.policy).toBeDefined();
    });

    it('should update retention period days', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        retentionPeriodDays: 180,
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should update multiple fields at once', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Old Policy',
          description: 'Old description',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Policy',
        description: 'Updated description',
        retentionPeriodDays: 365,
        piiRetentionPeriodDays: 180,
        legalBasis: 'GDPR Article 6(1)(f)',
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should update appliesToServices', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        appliesToServices: ['identity-svc', 'incident-svc'],
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should update appliesToEventTypes', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        appliesToEventTypes: ['user.login', 'user.logout'],
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should update autoDeleteEnabled flag', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        autoDeleteEnabled: true,
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });
  });

  describe('Not Found Errors', () => {
    it('should throw NotFoundError when policy does not exist', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Name',
      };

      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(
        `Retention policy with id ${testPolicyId.attributes.value} not found`,
      );
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError for non-existent id', async () => {
      // Arrange
      const nonExistentId = new UUID('99999999-9999-9999-9999-999999999999');
      const request: Request = {
        id: nonExistentId,
        policyName: 'Updated Name',
      };

      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Authorization Checks', () => {
    it('should enforce retention policy update authorization', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Policy',
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        {
          kind: 'retention-policy',
          uri: `tenant/${testTenantId.attributes.value}/retention-policy/${testPolicyId.attributes.value}`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        },
        'fine',
      );
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Policy',
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to update retention policies'),
      );

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockRetentionPolicyRepository.findById).not.toHaveBeenCalled();
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle updating only one field', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
          description: 'Original',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        description: 'Updated description only',
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should handle clearing optional fields', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
          description: 'Has description',
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: 60,
          legalBasis: 'Some basis',
          appliesToServices: ['svc1'],
          appliesToEventTypes: ['event1'],
          autoDeleteEnabled: true,
          isDefault: false,
          isActive: true,
        },
        {
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        description: undefined,
        piiRetentionPeriodDays: undefined,
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should handle empty arrays for appliesToServices', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
          description: null,
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: ['service1', 'service2'],
          appliesToEventTypes: null,
          autoDeleteEnabled: false,
          isDefault: false,
          isActive: true,
        },
        {
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        appliesToServices: [],
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should handle very short retention periods', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        retentionPeriodDays: 1,
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should handle very long retention periods', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        retentionPeriodDays: 3650, // 10 years
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation when fetching policy', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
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
          id: testPolicyId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.findById.mockResolvedValue(mockPolicy);
      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Policy',
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(testPolicyId, testTenantId);
    });

    it('should not allow updating policy from different tenant', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
        policyName: 'Updated Policy',
      };

      // Repository returns null because policy belongs to different tenant
      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });
});
