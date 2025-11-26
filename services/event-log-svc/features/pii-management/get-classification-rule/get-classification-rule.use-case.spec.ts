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
import { GetClassificationRule, type Deps, type Request } from './get-classification-rule.use-case';

describe('GetClassificationRule Use Case', () => {
  let useCase: GetClassificationRule;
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

    useCase = new GetClassificationRule(deps);
  });

  describe('Basic Functionality', () => {
    it('should successfully get a classification rule by ID', async () => {
      const mockRule = PIIClassificationRule.create(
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
          appliesToServices: ['user-service'],
          appliesToEventTypes: ['UserCreated'],
          confidenceThreshold: 0.95,
          isActive: true,
          priority: 50,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      const request: Request = { id: testRuleId };

      const result = await useCase.handle(mockCtx, request);

      expect(result).toEqual(mockRule);
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledOnce();
      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(testRuleId, testTenantId);
    });

    it('should get rule with all fields populated', async () => {
      const mockRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Credit Card Rule',
          description: 'Full credit card detection',
          fieldPattern: '.*card.*',
          valuePattern: '^\\d{16}$',
          piiType: 'credit_card',
          sensitivityLevel: 4,
          detectionMethod: 'regex',
          maskingStrategy: 'partial',
          appliesToServices: ['payment-service', 'order-service'],
          appliesToEventTypes: ['PaymentProcessed', 'OrderCreated'],
          confidenceThreshold: 0.99,
          isActive: true,
          priority: 100,
        },
        {
          id: testRuleId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result.attributes.description).toBe('Full credit card detection');
      expect(result.attributes.valuePattern).toBe('^\\d{16}$');
      expect(result.attributes.appliesToServices).toEqual(['payment-service', 'order-service']);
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
    it('should enforce authorization before getting rule', async () => {
      const mockRule = PIIClassificationRule.create(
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

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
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
        new ForbiddenError('Insufficient permissions to read PII classification rule'),
      );

      const request: Request = { id: testRuleId };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockPIIClassificationRuleRepository.findById).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle inactive rules', async () => {
      const mockRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Inactive Rule',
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

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result.attributes.isActive).toBe(false);
    });

    it('should handle rules with null optional fields', async () => {
      const mockRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: 'Minimal Rule',
          description: null,
          fieldPattern: '.*test.*',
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

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      const result = await useCase.handle(mockCtx, { id: testRuleId });

      expect(result.attributes.description).toBeNull();
      expect(result.attributes.valuePattern).toBeNull();
      expect(result.attributes.appliesToServices).toBeNull();
      expect(result.attributes.appliesToEventTypes).toBeNull();
      expect(result.attributes.confidenceThreshold).toBeNull();
    });
  });

  describe('Tenant Isolation', () => {
    it('should only get rule for the resolved tenant', async () => {
      const mockRule = PIIClassificationRule.create(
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

      mockPIIClassificationRuleRepository.findById.mockResolvedValue(mockRule);

      await useCase.handle(mockCtx, { id: testRuleId });

      expect(mockPIIClassificationRuleRepository.findById).toHaveBeenCalledWith(testRuleId, testTenantId);
    });

    it('should enforce tenant isolation for different tenant', async () => {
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
    });
  });
});
