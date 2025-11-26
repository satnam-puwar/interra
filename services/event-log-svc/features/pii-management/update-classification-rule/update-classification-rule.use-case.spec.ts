import { PIIClassificationRule } from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError, NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  buildMockedContext,
  createMockAuthorizationService,
  createMockPIIClassificationRuleRepository,
  createMockPrincipal,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateClassificationRule, type Deps, type Request } from './update-classification-rule.use-case';

describe('UpdateClassificationRule Use Case', () => {
  let useCase: UpdateClassificationRule;
  let mockPIIClassificationRuleRepository: MockedObject<IPIIClassificationRuleRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const testRuleId = new UUID('550e8400-e29b-41d4-a716-446655440000');

  beforeEach(() => {
    vi.clearAllMocks();

    mockPIIClassificationRuleRepository = createMockPIIClassificationRuleRepository();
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
      piiClassificationRuleRepository: mockPIIClassificationRuleRepository,
      authorizationService: mockAuthorizationService,
    };

    useCase = new UpdateClassificationRule(deps);
  });

  describe('Basic Functionality', () => {
    it('should successfully update rule name', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Old Rule Name',
          description: null,
          fieldPattern: '.*ssn.*',
          valuePattern: null,
          piiType: 'ssn',
          sensitivityLevel: 3,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Rule Name',
        },
      };

      const result = await useCase.handle(mockCtx, request);

      expect(result.rule.attributes.ruleName).toBe('New Rule Name');
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledOnce();
      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledOnce();
    });

    it('should successfully update description', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: 'Old description',
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          description: 'New description',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.description).toBe('New description');
    });

    it('should successfully update field pattern', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*old.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          fieldPattern: '.*new.*',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.fieldPattern).toBe('.*new.*');
    });

    it('should successfully update value pattern', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          valuePattern: '^\\d{4}-\\d{4}-\\d{4}-\\d{4}$',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.valuePattern).toBe('^\\d{4}-\\d{4}-\\d{4}-\\d{4}$');
    });

    it('should successfully update sensitivity level', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          sensitivityLevel: 4,
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.sensitivityLevel).toBe(4);
    });

    it('should successfully update detection method', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          detectionMethod: 'ml',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.detectionMethod).toBe('ml');
    });

    it('should successfully update masking strategy', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          maskingStrategy: 'hash',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.maskingStrategy).toBe('hash');
    });

    it('should successfully update multiple fields simultaneously', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Old Rule',
          description: 'Old description',
          fieldPattern: '.*old.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 1,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Rule',
          description: 'New description',
          sensitivityLevel: 3,
          priority: 100,
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.ruleName).toBe('New Rule');
      expect(existingRule.attributes.description).toBe('New description');
      expect(existingRule.attributes.sensitivityLevel).toBe(3);
      expect(existingRule.attributes.priority).toBe(100);
    });
  });

  describe('Not Found Errors', () => {
    it('should throw NotFoundError when rule does not exist', async () => {
      mockPIIClassificationRuleRepository.findById.mockResolvedValue(null);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Name',
        },
      };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(
        `Unable to locate PIIClassificationRule with id ${testRuleId.attributes.value}`,
      );
      expect(mockPIIClassificationRuleRepository.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError for non-existent ID', async () => {
      const nonExistentId = '99999999-9999-9999-9999-999999999999';
      mockPIIClassificationRuleRepository.findById.mockResolvedValue(null);

      const request: Request = {
        id: nonExistentId,
        updates: {
          ruleName: 'New Name',
        },
      };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
    });
  });

  describe('Authorization', () => {
    it('should enforce authorization before updating rule', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Name',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        expect.objectContaining({
          kind: 'pii-classification',
          id: testRuleId.attributes.value,
          tenant: testTenantId,
        }),
        'fine',
      );
    });

    it('should throw ForbiddenError when user lacks permission', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('Insufficient permissions to update PII classification rule'),
      );

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Name',
        },
      };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockPIIClassificationRuleRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle updating appliesToServices array', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          appliesToServices: ['service1', 'service2', 'service3'],
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.appliesToServices).toEqual(['service1', 'service2', 'service3']);
    });

    it('should handle updating appliesToEventTypes array', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          appliesToEventTypes: ['Event1', 'Event2'],
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.appliesToEventTypes).toEqual(['Event1', 'Event2']);
    });

    it('should handle updating priority to boundary values', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const priorities = [0, 100, 200];

      for (const priority of priorities) {
        vi.clearAllMocks();
        mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
        mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

        await useCase.handle(mockCtx, {
          id: testRuleId.attributes.value,
          updates: { priority },
        });

        expect(existingRule.attributes.priority).toBe(priority);
      }
    });

    it('should handle updating confidence threshold', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: 0.8,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          confidenceThreshold: 0.95,
        },
      };

      await useCase.handle(mockCtx, request);

      expect(existingRule.attributes.confidenceThreshold).toBe(0.95);
    });

    it('should handle empty updates object', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {},
      };

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledOnce();
    });
  });

  describe('Tenant Isolation', () => {
    it('should only update rules for the resolved tenant', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Test Rule',
          description: null,
          fieldPattern: '.*test.*',
          valuePattern: null,
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Name',
        },
      };

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(new UUID(request.id), testTenantId);
    });

    it('should not update rules from different tenant', async () => {
      const differentTenantId = new UUID('12345678-1234-1234-1234-123456789012');
      const differentPrincipal = createMockPrincipal({
        userId: testUserId,
        tenantId: differentTenantId,
      });

      const differentCtx = buildMockedContext({
        principal: differentPrincipal,
        resolvedTenantId: differentTenantId,
      });

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(null);

      const request: Request = {
        id: testRuleId.attributes.value,
        updates: {
          ruleName: 'New Name',
        },
      };

      await expect(useCase.handle(differentCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(testRuleId, differentTenantId);
    });
  });
});
