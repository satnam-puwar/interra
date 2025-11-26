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
import { GetClassificationRules, type Deps, type Request } from './get-classification-rules.use-case';

describe('GetClassificationRules Use Case', () => {
  let useCase: GetClassificationRules;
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

    useCase = new GetClassificationRules(deps);
  });

  describe('Basic Functionality', () => {
    it('should successfully get classification rules with no filters', async () => {
      const mockRules = [
        PIIClassificationRule.create(
          {
            tenantId: testTenantId,
            ruleName: 'SSN Rule',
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
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        ),
      ];

      const mockResult = {
        data: mockRules,
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 1,
        },
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue(mockResult);

      const request: Request = { limit: 10 };

      const result = await useCase.handle(mockCtx, request);

      expect(result).toEqual(mockResult);
      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledOnce();
      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(request, testTenantId);
    });

    it('should return empty results when no rules match', async () => {
      const mockResult = {
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue(mockResult);

      const request: Request = { limit: 10 };

      const result = await useCase.handle(mockCtx, request);

      expect(result).toEqual(mockResult);
      expect(result.data).toHaveLength(0);
    });

    it('should return multiple rules with pagination', async () => {
      const mockRules = Array.from({ length: 3 }, (_, i) =>
        PIIClassificationRule.create(
          {
            tenantId: testTenantId,
            ruleName: `Rule ${i + 1}`,
            description: null,
            fieldPattern: `.*field${i}.*`,
            valuePattern: null,
            piiType: 'other',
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
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        ),
      );

      const mockResult = {
        data: mockRules,
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 3,
        },
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, { limit: 10 });

      expect(result.data).toHaveLength(3);
      expect(result.pagination.totalCount).toBe(3);
    });
  });

  describe('Filtering', () => {
    it('should filter by isActive', async () => {
      const request: Request = {
        isActive: true,
        limit: 10,
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ isActive: true }),
        testTenantId,
      );
    });

    it('should filter by piiType', async () => {
      const request: Request = {
        piiType: 'ssn',
        limit: 10,
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ piiType: 'ssn' }),
        testTenantId,
      );
    });

    it('should filter by sensitivityLevel', async () => {
      const request: Request = {
        sensitivityLevel: 3,
        limit: 10,
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ sensitivityLevel: 3 }),
        testTenantId,
      );
    });

    it('should filter by appliesTo service', async () => {
      const request: Request = {
        appliesToService: 'payment-service',
        limit: 10,
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ appliesToService: 'payment-service' }),
        testTenantId,
      );
    });

    it('should handle multiple filters simultaneously', async () => {
      const request: Request = {
        isActive: true,
        piiType: 'credit_card',
        sensitivityLevel: 4,
        limit: 10,
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          isActive: true,
          piiType: 'credit_card',
          sensitivityLevel: 4,
        }),
        testTenantId,
      );
    });
  });

  describe('Pagination', () => {
    it('should handle pagination parameters with cursor', async () => {
      const request: Request = {
        limit: 20,
        cursor: 'cursor_abc123',
      };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 20,
          hasMore: true,
          nextCursor: 'cursor_def456',
          totalCount: 50,
        },
      });

      const result = await useCase.handle(mockCtx, request);

      expect(result.pagination.limit).toBe(20);
      expect(result.pagination.hasMore).toBe(true);
      expect(result.pagination.nextCursor).toBe('cursor_def456');
      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(request, testTenantId);
    });

    it('should use default pagination when not specified', async () => {
      const request: Request = { limit: 10 };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      const result = await useCase.handle(mockCtx, request);

      expect(result.pagination.limit).toBe(10);
      expect(result.pagination.hasMore).toBe(false);
    });
  });

  describe('Authorization', () => {
    it('should enforce authorization before getting rules', async () => {
      const request: Request = { limit: 10 };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
        expect.objectContaining({
          kind: 'pii-classification',
          id: '*',
          tenant: testTenantId,
        }),
        'fine',
      );
    });

    it('should throw ForbiddenError when user lacks permission', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('Insufficient permissions to read PII classification rules'),
      );

      const request: Request = {};

      await expect(useCase.handle(mockCtx, request)).rejects.toThrow(ForbiddenError);
      expect(mockPIIClassificationRuleRepository.findMany).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle large result sets', async () => {
      const mockRules = Array.from({ length: 100 }, (_, i) =>
        PIIClassificationRule.create(
          {
            tenantId: testTenantId,
            ruleName: `Rule ${i + 1}`,
            description: null,
            fieldPattern: `.*field${i}.*`,
            valuePattern: null,
            piiType: 'other',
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
            createdBy: testUserId,
            updatedBy: testUserId,
          },
        ),
      );

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: mockRules.slice(0, 50),
        pagination: {
          limit: 50,
          hasMore: true,
          nextCursor: 'cursor_page2',
          totalCount: 100,
        },
      });

      const result = await useCase.handle(mockCtx, { limit: 50 });

      expect(result.data).toHaveLength(50);
      expect(result.pagination.totalCount).toBe(100);
      expect(result.pagination.hasMore).toBe(true);
    });
  });

  describe('Tenant Isolation', () => {
    it('should only return rules for the resolved tenant', async () => {
      const request: Request = { limit: 10 };

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(mockCtx, request);

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith(request, testTenantId);
    });

    it('should enforce different tenant isolation for different tenants', async () => {
      const differentTenantId = new UUID();
      const differentPrincipal = createMockPrincipal({
        userId: testUserId,
        tenantId: differentTenantId,
      });

      const differentCtx = buildMockedContext({
        principal: differentPrincipal,
        resolvedTenantId: differentTenantId,
      });

      mockPIIClassificationRuleRepository.findMany.mockResolvedValue({
        data: [],
        pagination: {
          limit: 10,
          hasMore: false,
          totalCount: 0,
        },
      });

      await useCase.handle(differentCtx, { limit: 10 });

      expect(mockPIIClassificationRuleRepository.findMany).toHaveBeenCalledWith({ limit: 10 }, differentTenantId);
      expect(mockPIIClassificationRuleRepository.findMany).not.toHaveBeenCalledWith(expect.anything(), testTenantId);
    });
  });
});
