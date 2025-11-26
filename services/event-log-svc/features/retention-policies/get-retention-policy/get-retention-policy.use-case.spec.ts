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
import { GetRetentionPolicy, type Deps, type Request } from './get-retention-policy.use-case';

describe('GetRetentionPolicy Use Case', () => {
  let useCase: GetRetentionPolicy;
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

    useCase = new GetRetentionPolicy(deps);
  });

  describe('Basic Get Functionality', () => {
    it('should get retention policy by id', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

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

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy).toBeDefined();
      expect(result.policy.id).toEqual(testPolicyId);
      expect(result.policy.attributes.policyName).toBe('Test Policy');
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(testPolicyId, testTenantId);
    });

    it('should get retention policy with all fields populated', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Comprehensive Policy',
          description: 'A comprehensive test policy',
          retentionPeriodDays: 365,
          piiRetentionPeriodDays: 180,
          legalBasis: 'GDPR Article 6(1)(f)',
          appliesToServices: ['identity-svc', 'incident-svc'],
          appliesToEventTypes: ['user.login', 'incident.created'],
          autoDeleteEnabled: true,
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

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.description).toBe('A comprehensive test policy');
      expect(result.policy.attributes.piiRetentionPeriodDays).toBe(180);
      expect(result.policy.attributes.legalBasis).toBe('GDPR Article 6(1)(f)');
      expect(result.policy.attributes.appliesToServices).toEqual(['identity-svc', 'incident-svc']);
      expect(result.policy.attributes.autoDeleteEnabled).toBe(true);
      expect(result.policy.attributes.isDefault).toBe(true);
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
    });
  });

  describe('Authorization Checks', () => {
    it('should enforce retention policy read authorization', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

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
        id: testPolicyId,
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to read retention policies'),
      );

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockRetentionPolicyRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should get inactive policy', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: 'Inactive Policy',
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

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.isActive).toBe(false);
    });

    it('should get default policy', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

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

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.isDefault).toBe(true);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation when fetching policy', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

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

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.findById).toHaveBeenCalledWith(testPolicyId, testTenantId);
    });

    it('should not allow access to policy from different tenant', async () => {
      // Arrange
      const request: Request = {
        id: testPolicyId,
      };

      // Repository returns null because policy belongs to different tenant
      mockRetentionPolicyRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
    });
  });
});
