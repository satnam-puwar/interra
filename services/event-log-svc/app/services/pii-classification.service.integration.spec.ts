import type {
  CreatePIIClassificationRuleRequest,
  PIIClassificationRequest,
  PIIClassificationRule,
  PIIClassificationRuleAttributes,
  UpdatePIIClassificationRuleRequest,
} from '@domain/entities/pii-classification.entity';
import { PIIClassificationRule as PIIClassificationRuleEntity } from '@domain/entities/pii-classification.entity';
import type { IEventLogAuthorizationClient } from '@domain/interfaces';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { Principal } from '@intterra/authz';
import { type EntityMetadata } from '@intterra/shared-domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PIIClassificationService } from './pii-classification.service';

describe('PIIClassificationService Integration Tests', () => {
  let service: PIIClassificationService;
  let mockRepository: IPIIClassificationRuleRepository;
  let mockAuthClient: IEventLogAuthorizationClient;
  let mockPrincipal: Principal;
  let mockTenantId: UUID;
  const systemId = new UUID();
  const adminId = new UUID();

  const mockRuleAttributes: PIIClassificationRuleAttributes = {
    tenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
    ruleName: 'email-detection',
    description: 'Detect email addresses in event data',
    fieldPattern: '.*email.*',
    valuePattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}',
    piiType: 'email',
    sensitivityLevel: 4,
    detectionMethod: 'regex',
    maskingStrategy: 'redact',
    appliesToServices: ['*'],
    appliesToEventTypes: ['*'],
    confidenceThreshold: 0.85,
    isActive: true,
    priority: 100,
  };

  const mockRuleMetadata: EntityMetadata = {
    id: new UUID(),
    createdBy: systemId,
    updatedBy: adminId,
    createdAt: new Date(),
    updatedAt: new Date(),
    isDeleted: false,
  };

  let mockRule: PIIClassificationRule;

  beforeEach(() => {
    mockRule = PIIClassificationRuleEntity.create(mockRuleAttributes, mockRuleMetadata);

    mockTenantId = new UUID();
    mockPrincipal = {
      authenticated: true,
      userId: new UUID(),
      tenantId: mockTenantId,
    };

    mockRepository = {
      create: vi.fn().mockResolvedValue(mockRule),
      findById: vi.fn().mockResolvedValue(mockRule),
      findMany: vi.fn().mockResolvedValue({
        items: [mockRule],
        totalCount: 1,
        hasNextPage: false,
        nextCursor: '',
      }),
      update: vi.fn().mockResolvedValue(mockRule),
      deactivate: vi.fn().mockResolvedValue(undefined),
      softDelete: vi.fn().mockResolvedValue(undefined),
      findApplicableRules: vi.fn().mockResolvedValue([mockRule]),
    } as any;

    mockAuthClient = {
      enforcePIIClassificationRead: vi.fn(),
      enforcePIIClassificationWrite: vi.fn(),
      enforcePIIClassificationClassify: vi.fn(),
    } as any;

    service = new PIIClassificationService(mockRepository, mockAuthClient);
  });

  describe('Rule Management', () => {
    it('should create a new PII classification rule', async () => {
      const request: CreatePIIClassificationRuleRequest = {
        ruleName: 'test-rule',
        description: 'Test rule for detecting email addresses',
        fieldPattern: '.*email.*',
        valuePattern: '[\\w\\.-]+@[\\w\\.-]+',
        piiType: 'email',
        sensitivityLevel: 4,
        detectionMethod: 'regex',
        maskingStrategy: 'redact',
        appliesToServices: ['identity-svc'],
        appliesToEventTypes: ['user_created'],
        confidenceThreshold: 0.9,
        priority: 90,
      };

      const result = await service.createRule(request, mockPrincipal);

      expect(mockAuthClient.enforcePIIClassificationWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        undefined,
        mockTenantId,
      );
      expect(mockRepository.create).toHaveBeenCalled();
      expect(result).toEqual(mockRule);
    });

    it('should update an existing rule with authorization check', async () => {
      const updates: UpdatePIIClassificationRuleRequest = {
        description: 'Updated description',
        sensitivityLevel: 4,
      };

      const ruleId = new UUID();
      const result = await service.updateRule(ruleId.attributes.value, updates, mockPrincipal);

      expect(mockAuthClient.enforcePIIClassificationWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
        ruleId.attributes.value,
        mockTenantId,
      );
      expect(mockRepository.update).toHaveBeenCalled();
      expect(result).toEqual(mockRule);
    });

    it('should retrieve a rule by ID', async () => {
      const ruleId = new UUID();
      const result = await service.getRuleById(ruleId.attributes.value, mockPrincipal);

      expect(mockAuthClient.enforcePIIClassificationRead).toHaveBeenCalledWith(
        mockPrincipal,
        ruleId.attributes.value,
        mockTenantId,
      );
      expect(mockRepository.findById).toHaveBeenCalledWith(ruleId, mockTenantId);
      expect(result).toEqual(mockRule);
    });

    it('should delete a rule with proper authorization', async () => {
      const ruleId = new UUID();

      await service.deleteRule(ruleId.attributes.value, mockPrincipal);

      expect(mockAuthClient.enforcePIIClassificationWrite).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        ruleId.attributes.value,
        mockTenantId,
      );
      expect(mockRepository.softDelete).toHaveBeenCalledWith(ruleId, mockTenantId, mockPrincipal.userId);
    });
  });

  describe('PII Classification', () => {
    it('should classify event data and identify PII fields', async () => {
      const request: PIIClassificationRequest = {
        eventData: {
          userEmail: 'john.doe@example.com',
          phoneNumber: '+1-555-0123',
          message: 'Hello world',
          timestamp: '2024-01-15T10:30:00Z',
        },
        eventType: 'user_created',
        service: 'identity-svc',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      };

      mockRepository.findApplicableRules = vi.fn().mockResolvedValue([mockRule]);

      const result = await service.classifyEventData(request);

      expect(result).toMatchObject({
        eventLogId: '',
        classifications: expect.any(Array),
        totalPIIFields: expect.any(Number),
        highestSensitivityLevel: expect.any(Number),
        complianceFlags: expect.any(Object),
        classifiedAt: expect.any(Date),
      });
      expect(result.classifications.length).toBeGreaterThan(0);
      expect(result.totalPIIFields).toBeGreaterThan(0);

      expect(mockRepository.findApplicableRules).toHaveBeenCalledWith(
        expect.any(UUID),
        request.service,
        request.eventType,
      );
    });

    it('should return no PII when no patterns match', async () => {
      const request: PIIClassificationRequest = {
        eventData: {
          message: 'Hello world',
          timestamp: '2024-01-15T10:30:00Z',
          count: 42,
        },
        eventType: 'system_log',
        service: 'logging-svc',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      };

      const result = await service.classifyEventData(request);

      expect(result).toMatchObject({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: expect.any(Object),
        classifiedAt: expect.any(Date),
      });
    });
  });

  describe('Specialized Classification', () => {
    it('should classify complex nested data structures', async () => {
      const data = {
        user: {
          profile: {
            email: 'nested@example.com',
            personalInfo: {
              name: 'John Doe',
            },
          },
        },
        metadata: {
          timestamp: '2024-01-15T10:30:00Z',
        },
      };

      const context = {
        eventType: 'user_profile_update',
        source: 'identity-svc',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      };

      const result = await service.classifyData(data, context, mockPrincipal);

      expect(result).toMatchObject({
        piiFields: expect.any(Array),
        overallRisk: expect.any(Number),
        complianceRequirements: expect.any(Array),
      });
    });
  });

  describe('Rule Querying', () => {
    it('should retrieve paginated rule list', async () => {
      const criteria = {
        isActive: true,
        piiTypes: ['email', 'phone'],
        limit: 10,
        offset: 0,
      };

      const result = await service.getRules(criteria, mockPrincipal);

      expect(mockRepository.findMany).toHaveBeenCalledWith(criteria, mockTenantId);
      expect(result).toMatchObject({
        items: [mockRule],
        totalCount: 1,
        hasNextPage: false,
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle repository errors gracefully', async () => {
      const request: PIIClassificationRequest = {
        eventData: {},
        eventType: 'test',
        service: 'test',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      };

      mockRepository.findApplicableRules = vi.fn().mockRejectedValue(new Error('Database error'));

      await expect(service.classifyEventData(request)).rejects.toThrow('Database error');
    });
  });
});
