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
import { DeleteClassificationRule, type Deps, type Request } from './delete-classification-rule.use-case';

describe('DeleteClassificationRule Use Case', () => {
  let useCase: DeleteClassificationRule;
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

    useCase = new DeleteClassificationRule(deps);
  });

  describe('Basic Functionality', () => {
    it('should successfully deactivate a classification rule', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'SSN Detection Rule',
          description: 'Detects social security numbers',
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

      const request: Request = { id: testRuleId };

      const result = await useCase.handle(mockCtx, request);

      expect(result.success).toBe(true);
      expect(existingRule.attributes.isActive).toBe(false);
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledOnce();
      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledWith(existingRule);
    });

    it('should mark rule as inactive using deactivate method', async () => {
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

      expect(existingRule.attributes.isActive).toBe(true);

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(existingRule.attributes.isActive).toBe(false);
    });

    it('should update audit fields on deactivation', async () => {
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
          updatedBy: new UUID('00000000-0000-0000-0000-000000000000'),
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(existingRule.updatedBy).toEqual(testUserId);
      expect(existingRule.updatedAt).toBeInstanceOf(Date);
    });

    it('should return success true after successful deactivation', async () => {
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

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result).toEqual({ success: true });
    });
  });

  describe('Not Found Errors', () => {
    it('should throw NotFoundError when rule does not exist', async () => {
      mockPIIClassificationRuleRepository.findById.mockResolvedValue(null);

      const request: Request = { id: testRuleId };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(
        `Unable to locate PIIClassificationRule with id ${testRuleId.attributes.value}`,
      );
      expect(mockPIIClassificationRuleRepository.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError for non-existent ID', async () => {
      const nonExistentId = new UUID('99999999-9999-9999-9999-999999999999');
      mockPIIClassificationRuleRepository.findById.mockResolvedValue(null);

      const request: Request = { id: nonExistentId };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(nonExistentId, testTenantId);
    });
  });

  describe('Authorization', () => {
    it('should enforce authorization before deleting rule', async () => {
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

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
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
        new ForbiddenError('Insufficient permissions to delete PII classification rule'),
      );

      const request: Request = { id: testRuleId };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockPIIClassificationRuleRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should successfully deactivate an already inactive rule', async () => {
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
          isActive: false,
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

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result.success).toBe(true);
      expect(existingRule.attributes.isActive).toBe(false);
    });

    it('should handle deactivating rule with complex configuration', async () => {
      const existingRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Complex Rule',
          description: 'A complex rule with many settings',
          fieldPattern: '.*complex.*',
          valuePattern: '^[A-Z]{3}\\d{6}$',
          piiType: 'custom',
          sensitivityLevel: 5,
          detectionMethod: 'ml',
          maskingStrategy: 'tokenize',
          appliesToServices: ['service1', 'service2', 'service3'],
          appliesToEventTypes: ['Event1', 'Event2', 'Event3'],
          confidenceThreshold: 0.99,
          isActive: true,
          priority: 200,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(existingRule);
      mockPIIClassificationRuleRepository.save.mockResolvedValue(existingRule);

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result.success).toBe(true);
      expect(existingRule.attributes.isActive).toBe(false);
      // Other fields should remain unchanged
      expect(existingRule.attributes.ruleName).toBe('Complex Rule');
      expect(existingRule.attributes.priority).toBe(200);
      expect(existingRule.attributes.sensitivityLevel).toBe(5);
    });
  });

  describe('Tenant Isolation', () => {
    it('should only delete rules for the resolved tenant', async () => {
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

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(testRuleId, testTenantId);
    });

    it('should not delete rules from different tenant', async () => {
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

      const request: Request = { id: testRuleId };

      await expect(useCase.handle(differentCtx, request)).rejects.toThrow(NotFoundError);
      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(testRuleId, differentTenantId);
      expect(mockPIIClassificationRuleRepository.save).not.toHaveBeenCalled();
    });

    it('should enforce tenant isolation in authorization check', async () => {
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

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        expect.objectContaining({
          tenant: testTenantId,
        }),
        'fine',
      );
    });
  });

  describe('Soft Delete Pattern', () => {
    it('should use soft delete by deactivating rather than hard delete', async () => {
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

      await useCase.handle(mockCtx, { id: testRuleId });

      // Verify the rule is saved (not deleted from database)
      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledWith(existingRule);
      // Verify the rule is marked as inactive
      expect(existingRule.attributes.isActive).toBe(false);
    });
  });
});
