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
import { CreateRetentionPolicy, type Deps, type Request } from './create-retention-policy.use-case';

describe('CreateRetentionPolicy Use Case', () => {
  let useCase: CreateRetentionPolicy;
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

    useCase = new CreateRetentionPolicy(deps);
  });

  describe('Basic Create Functionality', () => {
    it('should create retention policy with required fields', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Standard Retention',
        retentionPeriodDays: 90,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy).toBeDefined();
      expect(result.policy.attributes.policyName).toBe(request.policyName);
      expect(result.policy.attributes.retentionPeriodDays).toBe(request.retentionPeriodDays);
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(expect.any(RetentionPolicy));
    });

    it('should create retention policy with all optional fields', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Comprehensive Policy',
        description: 'A comprehensive retention policy',
        retentionPeriodDays: 365,
        piiRetentionPeriodDays: 180,
        legalBasis: 'GDPR Article 6(1)(f)',
        appliesToServices: ['identity-svc', 'incident-svc'],
        appliesToEventTypes: ['user.login', 'incident.created'],
        autoDeleteEnabled: true,
        isDefault: true,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: request.description ?? null,
          retentionPeriodDays: request.retentionPeriodDays,
          piiRetentionPeriodDays: request.piiRetentionPeriodDays ?? null,
          legalBasis: request.legalBasis ?? null,
          appliesToServices: request.appliesToServices ?? null,
          appliesToEventTypes: request.appliesToEventTypes ?? null,
          autoDeleteEnabled: request.autoDeleteEnabled ?? false,
          isDefault: request.isDefault ?? false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.description).toBe(request.description);
      expect(result.policy.attributes.piiRetentionPeriodDays).toBe(request.piiRetentionPeriodDays);
      expect(result.policy.attributes.legalBasis).toBe(request.legalBasis);
      expect(result.policy.attributes.appliesToServices).toEqual(request.appliesToServices);
      expect(result.policy.attributes.appliesToEventTypes).toEqual(request.appliesToEventTypes);
      expect(result.policy.attributes.autoDeleteEnabled).toBe(request.autoDeleteEnabled);
      expect(result.policy.attributes.isDefault).toBe(request.isDefault);
    });

    it('should set default values for optional fields when not provided', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Minimal Policy',
        retentionPeriodDays: 30,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.autoDeleteEnabled).toBe(false);
      expect(result.policy.attributes.isDefault).toBe(false);
      expect(result.policy.attributes.isActive).toBe(true);
    });

    it('should set createdBy and updatedBy from principal', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Audit Test Policy',
        retentionPeriodDays: 60,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockRetentionPolicyRepository.save).toHaveBeenCalledWith(expect.any(RetentionPolicy));
      const savedPolicy = mockRetentionPolicyRepository.save.mock.calls[0][0];
      expect(savedPolicy.createdBy).toEqual(testUserId);
      expect(savedPolicy.updatedBy).toEqual(testUserId);
    });
  });

  describe('Authorization Checks', () => {
    it('should enforce retention policy create authorization', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Test Policy',
        retentionPeriodDays: 90,
      };

      // Act
      await useCase.handle(mockCtx, request);

      // Assert
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        {
          kind: 'retention-policy',
          uri: `tenant/${testTenantId.attributes.value}/retention-policy`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        },
        'fine',
      );
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Unauthorized Policy',
        retentionPeriodDays: 90,
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to create retention policies'),
      );

      // Act & Assert
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockRetentionPolicyRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle very short retention periods', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Short Retention',
        retentionPeriodDays: 1,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.retentionPeriodDays).toBe(1);
    });

    it('should handle very long retention periods', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Long Retention',
        retentionPeriodDays: 3650, // 10 years
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.retentionPeriodDays).toBe(3650);
    });

    it('should handle empty arrays for appliesToServices and appliesToEventTypes', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Empty Arrays Policy',
        retentionPeriodDays: 90,
        appliesToServices: [],
        appliesToEventTypes: [],
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
          piiRetentionPeriodDays: null,
          legalBasis: null,
          appliesToServices: [],
          appliesToEventTypes: [],
          autoDeleteEnabled: false,
          isDefault: false,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.appliesToServices).toEqual([]);
      expect(result.policy.attributes.appliesToEventTypes).toEqual([]);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation by using resolvedTenantId', async () => {
      // Arrange
      const request: Request = {
        policyName: 'Tenant Isolated Policy',
        retentionPeriodDays: 90,
      };

      const mockPolicy = RetentionPolicy.create(
        {
          tenantId: testTenantId,
          policyName: request.policyName,
          description: null,
          retentionPeriodDays: request.retentionPeriodDays,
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
      );

      mockRetentionPolicyRepository.save.mockResolvedValue(mockPolicy);

      // Act
      const result = await useCase.handle(mockCtx, request);

      // Assert
      expect(result.policy.attributes.tenantId).toEqual(testTenantId);
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        expect.objectContaining({ tenant: testTenantId }),
        'fine',
      );
    });
  });
});
