import { PIIClassificationRule } from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError } from '@intterra/errors';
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
import { CreateClassificationRule, type Deps, type Request } from './create-classification-rule.use-case';

describe('CreateClassificationRule Use Case', () => {
  let useCase: CreateClassificationRule;
  let mockPIIClassificationRuleRepository: MockedObject<IPIIClassificationRuleRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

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

    useCase = new CreateClassificationRule(deps);
  });

  describe('Basic Functionality', () => {
    it('should successfully create a PII classification rule with minimal fields', async () => {
      const request: Request = {
        ruleName: 'SSN Detection Rule',
        fieldPattern: '.*ssn.*',
        piiType: 'ssn',
        sensitivityLevel: 3,
      };

      const mockRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: request.ruleName,
          description: null,
          fieldPattern: request.fieldPattern,
          valuePattern: null,
          piiType: request.piiType,
          sensitivityLevel: request.sensitivityLevel,
          detectionMethod: 'regex',
          maskingStrategy: 'redact',
          appliesToServices: null,
          appliesToEventTypes: null,
          confidenceThreshold: null,
          isActive: true,
          priority: 50,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.save.mockResolvedValue(mockRule);

      const result = await useCase.handle(mockCtx, request);

      expect(result.rule).toEqual(mockRule);
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledOnce();
      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledOnce();
    });

    it('should successfully create a rule with all optional fields', async () => {
      const request: Request = {
        ruleName: 'Credit Card Detection',
        description: 'Detects credit card numbers',
        fieldPattern: '.*card.*',
        valuePattern: '^\\d{16}$',
        piiType: 'credit_card',
        sensitivityLevel: 4,
        detectionMethod: 'regex',
        maskingStrategy: 'partial',
        appliesToServices: ['payment-service', 'order-service'],
        appliesToEventTypes: ['PaymentProcessed', 'OrderCreated'],
        confidenceThreshold: 0.95,
        priority: 100,
      };

      const mockRule = PIIClassificationRule.create(
        {
          tenantId: testTenantId,
          ruleName: request.ruleName,
          description: request.description ?? null,
          fieldPattern: request.fieldPattern,
          valuePattern: request.valuePattern ?? null,
          piiType: request.piiType,
          sensitivityLevel: request.sensitivityLevel,
          detectionMethod: request.detectionMethod ?? 'regex',
          maskingStrategy: request.maskingStrategy ?? 'redact',
          appliesToServices: request.appliesToServices ?? null,
          appliesToEventTypes: request.appliesToEventTypes ?? null,
          confidenceThreshold: request.confidenceThreshold ?? null,
          isActive: true,
          priority: request.priority ?? 50,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockPIIClassificationRuleRepository.save.mockResolvedValue(mockRule);

      const result = await useCase.handle(mockCtx, request);

      expect(result.rule).toEqual(mockRule);
      expect(mockPIIClassificationRuleRepository.save).toHaveBeenCalledOnce();
    });

    it('should create rule with correct tenant isolation', async () => {
      const request: Request = {
        ruleName: 'Email Detection',
        fieldPattern: '.*email.*',
        piiType: 'email',
        sensitivityLevel: 2,
      };

      await useCase.handle(mockCtx, request);

      const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
      expect(savedRule.attributes.tenantId).toEqual(testTenantId);
    });

    it('should set default values for optional fields', async () => {
      const request: Request = {
        ruleName: 'Phone Number',
        fieldPattern: '.*phone.*',
        piiType: 'phone',
        sensitivityLevel: 2,
      };

      await useCase.handle(mockCtx, request);

      const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
      expect(savedRule.attributes.detectionMethod).toBe('regex');
      expect(savedRule.attributes.maskingStrategy).toBe('redact');
      expect(savedRule.attributes.priority).toBe(50);
      expect(savedRule.attributes.isActive).toBe(true);
    });
  });

  describe('Authorization', () => {
    it('should enforce authorization before creating rule', async () => {
      const request: Request = {
        ruleName: 'Test Rule',
        fieldPattern: '.*test.*',
        piiType: 'custom',
        sensitivityLevel: 1,
      };

      await useCase.handle(mockCtx, request);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        expect.objectContaining({
          kind: 'pii-classification',
          tenant: testTenantId,
        }),
        'fine',
      );
    });

    it('should throw ForbiddenError when user lacks permission', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('Insufficient permissions to create PII classification rule'),
      );

      const request: Request = {
        ruleName: 'Unauthorized Rule',
        fieldPattern: '.*test.*',
        piiType: 'custom',
        sensitivityLevel: 1,
      };

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockPIIClassificationRuleRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle different PII types', async () => {
      const piiTypes: Array<Request['piiType']> = [
        'ssn',
        'credit_card',
        'email',
        'phone',
        'address',
        'name',
        'custom',
      ];

      for (const piiType of piiTypes) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: `${piiType} Rule`,
          fieldPattern: `.*${piiType}.*`,
          piiType,
          sensitivityLevel: 2,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.piiType).toBe(piiType);
      }
    });

    it('should handle different detection methods', async () => {
      const detectionMethods: Array<Request['detectionMethod']> = ['regex', 'keyword', 'ml', 'custom'];

      for (const method of detectionMethods) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: 'Test Rule',
          fieldPattern: '.*test.*',
          piiType: 'custom',
          sensitivityLevel: 2,
          detectionMethod: method,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.detectionMethod).toBe(method);
      }
    });

    it('should handle different masking strategies', async () => {
      const maskingStrategies: Array<Request['maskingStrategy']> = ['redact', 'partial', 'hash', 'tokenize', 'encrypt'];

      for (const strategy of maskingStrategies) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: 'Test Rule',
          fieldPattern: '.*test.*',
          piiType: 'custom',
          sensitivityLevel: 2,
          maskingStrategy: strategy,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.maskingStrategy).toBe(strategy);
      }
    });

    it('should handle empty arrays for appliesToServices and appliesToEventTypes', async () => {
      const request: Request = {
        ruleName: 'Test Rule',
        fieldPattern: '.*test.*',
        piiType: 'custom',
        sensitivityLevel: 2,
        appliesToServices: [],
        appliesToEventTypes: [],
      };

      await useCase.handle(mockCtx, request);

      const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
      expect(savedRule.attributes.appliesToServices).toEqual([]);
      expect(savedRule.attributes.appliesToEventTypes).toEqual([]);
    });

    it('should handle boundary values for sensitivityLevel', async () => {
      const sensitivityLevels = [1, 2, 3, 4, 5];

      for (const level of sensitivityLevels) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: 'Test Rule',
          fieldPattern: '.*test.*',
          piiType: 'custom',
          sensitivityLevel: level,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.sensitivityLevel).toBe(level);
      }
    });

    it('should handle boundary values for priority', async () => {
      const priorities = [0, 50, 100, 200];

      for (const priority of priorities) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: 'Test Rule',
          fieldPattern: '.*test.*',
          piiType: 'custom',
          sensitivityLevel: 2,
          priority,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.priority).toBe(priority);
      }
    });

    it('should handle confidence threshold values', async () => {
      const thresholds = [0.5, 0.75, 0.9, 0.95, 0.99, 1.0];

      for (const threshold of thresholds) {
        vi.clearAllMocks();
        const request: Request = {
          ruleName: 'Test Rule',
          fieldPattern: '.*test.*',
          piiType: 'custom',
          sensitivityLevel: 2,
          confidenceThreshold: threshold,
        };

        await useCase.handle(mockCtx, request);

        const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
        expect(savedRule.attributes.confidenceThreshold).toBe(threshold);
      }
    });
  });

  describe('Tenant Isolation', () => {
    it('should not allow creating rules for different tenant', async () => {
      const differentTenantId = new UUID('12345678-1234-1234-1234-123456789012');
      const differentPrincipal = createMockPrincipal({
        userId: testUserId,
        tenantId: differentTenantId,
      });

      const differentCtx = buildMockedContext({
        principal: differentPrincipal,
        resolvedTenantId: differentTenantId,
      });

      const request: Request = {
        ruleName: 'Test Rule',
        fieldPattern: '.*test.*',
        piiType: 'custom',
        sensitivityLevel: 2,
      };

      await useCase.handle(differentCtx, request);

      const savedRule = mockPIIClassificationRuleRepository.save.mock.calls[0][0] as PIIClassificationRule;
      expect(savedRule.attributes.tenantId).toEqual(differentTenantId);
      expect(savedRule.attributes.tenantId).not.toEqual(testTenantId);
    });
  });
});
