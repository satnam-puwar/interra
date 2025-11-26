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
import { DeleteRetentionPolicy, type Deps, type Request } from './delete-retention-policy.use-case';

describe('DeleteRetentionPolicy Use Case', () => {
  let useCase: DeleteRetentionPolicy;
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

    useCase = new DeleteRetentionPolicy(deps);
  });

  describe('Basic Delete Functionality', () => {
    it('should soft delete retention policy', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Test Policy',
          description: 'A test policy',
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(testPolicyId, testTenantId);
    });

    it('should deactivate active policy', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Active Policy',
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should delete default policy', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Default Policy',
          description: null,
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
          autoDeleteEnabled: false,
          isDefault: true,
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should allow deleting already inactive policy', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Already Inactive',
          description: null,
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
          autoDeleteEnabled: false,
          isDefault: false,
          isActive: false,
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });
  });

  describe('Not Found Errors', () => {
    it('should throw NotFoundError when policy does not exist', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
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
      };

      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Authorization Checks', () => {
    it('should enforce retention policy delete authorization', async () => {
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
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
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
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to delete retention policies'),
      );

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockRetentionPolicyRepository.findById).not.toHaveBeenCalled();
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle deleting policy with all fields populated', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Comprehensive Policy',
          description: 'A comprehensive policy',
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: 180,
          legalBasis: 'GDPR Article 6(1)(f)',
          appliesToServices: ['identity-svc', 'incident-svc'],
          appliesToEventTypes: ['user.login', 'incident.created'],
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalled();
    });

    it('should handle deleting policy with auto-delete enabled', async () => {
      // Arrange
      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Auto-Delete Policy',
          description: null,
          retentionPeriodDays: 90,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: null,
          appliesToEventTypes: null,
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
      };

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.success).toBe(true);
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
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(testPolicyId, testTenantId);
    });

    it('should not allow deleting policy from different tenant', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

      // Repository returns null because policy belongs to different tenant
      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });

    it('should enforce tenant in authorization resource', async () => {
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
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        expect.objectContaining({ tenant: testTenantId }),
        'fine',
      );
    });
  });
});
