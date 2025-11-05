import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import { PIIAccessLogService } from './pii-access-log.service';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import type {
  CreatePIIAccessLogRequest,
  PIIAccessContext,
  PIIAccessLog,
} from '@domain/entities/pii-access-log.entity';

describe('PIIAccessLogService', () => {
  let service: PIIAccessLogService;
  let mockRepository: IPIIAccessLogRepository;
  let mockAuthClient: EventLogAuthorizationClient;
  let mockPrincipal: Principal;
  let mockTenantId: UUID;

  const mockAccessLog: PIIAccessLog = {
    id: 'access-log-123',
    eventLogId: 'event-456',
    principalId: 'user-789',
    tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    accessType: 'view',
    piiFields: ['email', 'phone'],
    accessReason: 'user_request',
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0...',
    sessionId: 'session-abc',
    correlationId: 'corr-def',
    accessedAt: new Date(),
    createdAt: new Date(),
    riskScore: 45,
    complianceFlags: {
      gdpr: { requiresNotification: false },
      ccpa: { accessLogged: true },
    },
  };

  beforeEach(() => {
    mockTenantId = new UUID();
    mockPrincipal = {
      authenticated: true,
      userId: new UUID(),
      tenantId: mockTenantId,
    };

    mockRepository = {
      create: vi.fn().mockResolvedValue(mockAccessLog),
      findById: vi.fn().mockResolvedValue(mockAccessLog),
      findMany: vi.fn().mockResolvedValue({
        items: [mockAccessLog],
        totalCount: 1,
        hasNextPage: false,
        nextCursor: '',
      }),
      findByEventLogId: vi.fn().mockResolvedValue([mockAccessLog]),
      findHighRiskAccesses: vi.fn().mockResolvedValue([mockAccessLog]),
      getAccessStats: vi.fn().mockResolvedValue({
        totalAccesses: 10,
        uniqueEvents: 5,
        averageRiskScore: 35.5,
        highRiskAccesses: 2,
      }),
    } as any;

    mockAuthClient = {
      enforcePIIAuditRead: vi.fn(),
      enforcePIIAuditWrite: vi.fn(),
    } as any;

    service = new PIIAccessLogService(mockRepository, mockAuthClient);
  });

  describe('logAccess', () => {
    it('should log PII access with proper risk calculation', async () => {
      const request: CreatePIIAccessLogRequest = {
        eventLogId: 'event-456',
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        accessType: 'view',
        piiFields: ['email', 'ssn'],
        accessReason: 'customer_support',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0...',
        sessionId: 'session-abc',
        correlationId: 'corr-def',
        riskScore: 0, // Will be calculated
      };

      const context: PIIAccessContext = {
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        sessionId: 'session-abc',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0...',
        accessReason: 'customer_support',
        correlationId: 'corr-def',
      };

      const result = await service.logAccess(request, context);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ...request,
          principalId: context.principalId,
          tenantId: context.tenantId,
          riskScore: expect.any(Number),
          complianceFlags: expect.any(Object),
        }),
      );

      expect(result).toEqual(mockAccessLog);
    });

    it('should calculate risk scores based on PII sensitivity', async () => {
      const request: CreatePIIAccessLogRequest = {
        eventLogId: 'event-456',
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        accessType: 'view',
        piiFields: ['ssn', 'taxId'], // High sensitivity fields
        accessReason: 'compliance_audit',
        riskScore: 0,
      };

      const context: PIIAccessContext = {
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        sessionId: 'session-abc',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0...',
        accessReason: 'compliance_audit',
        correlationId: 'corr-def',
      };

      await service.logAccess(request, context);

      const [[createCall]] = (mockRepository.create as any).mock.calls;
      // SSN/tax fields should result in elevated risk score
      expect(createCall.riskScore).toBeGreaterThan(25);
    });

    it('should generate appropriate compliance flags', async () => {
      const request: CreatePIIAccessLogRequest = {
        eventLogId: 'event-456',
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        accessType: 'view',
        piiFields: ['email'],
        accessReason: 'user_request',
        riskScore: 0,
      };

      const context: PIIAccessContext = {
        principalId: 'user-789',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        sessionId: 'session-abc',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0...',
        accessReason: 'user_request',
        correlationId: 'corr-def',
      };

      await service.logAccess(request, context);

      const [[createCall]] = (mockRepository.create as any).mock.calls;
      expect(createCall.complianceFlags).toMatchObject({
        gdpr: expect.objectContaining({
          articleApplies: expect.arrayContaining(['6', '32']),
          retentionRequired: true,
        }),
        ccpa: expect.objectContaining({
          accessLogged: true,
          consumerRightsMayApply: true,
        }),
        riskAssessment: expect.objectContaining({
          score: expect.any(Number),
          level: expect.any(String),
        }),
      });
    });
  });

  describe('Access Log Retrieval', () => {
    it('should retrieve access logs with proper authorization', async () => {
      const criteria = {
        eventLogId: 'event-456',
        dateFrom: new Date('2024-01-01'),
        dateTo: new Date('2024-01-31'),
      };

      const result = await service.getAccessLogs(criteria, mockPrincipal);

      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
      expect(mockRepository.findMany).toHaveBeenCalledWith(criteria, mockTenantId);
      expect(result).toMatchObject({
        items: [mockAccessLog],
        totalCount: 1,
      });
    });

    it('should retrieve access logs by event ID', async () => {
      const eventLogId = 'event-456';

      const result = await service.getAccessLogsByEvent(eventLogId, mockPrincipal);

      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
      expect(mockRepository.findByEventLogId).toHaveBeenCalledWith(eventLogId, mockTenantId);
      expect(result).toEqual([mockAccessLog]);
    });

    it('should retrieve high-risk accesses', async () => {
      const minRiskScore = 70;
      const limit = 10;

      const result = await service.getHighRiskAccesses(
        minRiskScore,
        mockPrincipal,
        mockTenantId,
        limit,
      );

      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
      expect(mockRepository.findHighRiskAccesses).toHaveBeenCalledWith(
        minRiskScore,
        mockTenantId,
        limit,
      );
      expect(result).toEqual([mockAccessLog]);
    });

    it('should get user access statistics', async () => {
      const userId = 'user-789';
      const periodHours = 24;

      const result = await service.getUserAccessStats(userId, periodHours, mockPrincipal);

      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
      expect(mockRepository.getAccessStats).toHaveBeenCalledWith(userId, mockTenantId, periodHours);
      expect(result).toMatchObject({
        totalAccesses: 10,
        uniqueEvents: 5,
        averageRiskScore: 35.5,
        highRiskAccesses: 2,
      });
    });
  });

  describe('Compliance Reporting', () => {
    it('should generate comprehensive compliance report', async () => {
      const criteria = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-31T23:59:59Z',
        includeDetails: true,
        groupBy: 'accessType' as const,
      };

      // Mock access logs with different risk levels
      const mockAccessLogs = [
        { ...mockAccessLog, id: 'low-risk', riskScore: 30 },
        { ...mockAccessLog, id: 'high-risk', riskScore: 85 }, // High risk
        { ...mockAccessLog, id: 'medium-risk', riskScore: 50 },
      ];

      mockRepository.findMany = vi.fn().mockResolvedValue({
        items: mockAccessLogs,
        totalCount: 3,
      });

      const result = await service.generateComplianceReport(criteria, mockPrincipal);

      expect(result).toMatchObject({
        reportId: expect.any(String),
        generatedAt: expect.any(String),
        period: {
          startDate: criteria.startDate,
          endDate: criteria.endDate,
        },
        summary: {
          totalAccesses: 3,
          highRiskAccesses: 1, // Only the 85 score
          averageRiskScore: expect.any(Number),
        },
        details: expect.arrayContaining([
          expect.objectContaining({
            accessLogId: 'low-risk',
            riskScore: 30,
          }),
          expect.objectContaining({
            accessLogId: 'high-risk',
            riskScore: 85,
          }),
        ]),
      });

      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
    });

    it('should generate report without details when not requested', async () => {
      const criteria = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-31T23:59:59Z',
        includeDetails: false,
      };

      mockRepository.findMany = vi.fn().mockResolvedValue({
        items: [mockAccessLog],
        totalCount: 1,
      });

      const result = await service.generateComplianceReport(criteria, mockPrincipal);

      expect(result).not.toHaveProperty('details');
      expect(result.summary).toMatchObject({
        totalAccesses: 1,
        highRiskAccesses: 0, // mockAccessLog has riskScore: 45, below 70 threshold
        averageRiskScore: 45,
      });
    });

    it('should identify compliance violations in reports', async () => {
      // Mock access log with compliance issues
      const violatingAccessLog = {
        ...mockAccessLog,
        riskScore: 95, // High risk
        accessReason: '', // Missing access reason - violation
        complianceFlags: {
          gdpr: { requiresNotification: true, notified: false }, // GDPR violation
          riskAssessment: { alertRequired: true },
        },
      };

      mockRepository.findMany = vi.fn().mockResolvedValue({
        items: [violatingAccessLog],
        totalCount: 1,
      });

      const criteria = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-31T23:59:59Z',
        includeDetails: true,
      };

      const result = await service.generateComplianceReport(criteria, mockPrincipal);

      expect(result.summary.complianceViolations).toBe(1);
      expect(result.details?.[0]).toMatchObject({
        complianceIssues: expect.arrayContaining([
          'high_risk_access',
          'missing_access_reason',
          'gdpr_notification_required',
          'risk_alert_triggered',
        ]),
      });
    });
  });

  describe('Audit Trail Generation', () => {
    it('should generate complete audit trail for event', async () => {
      const eventLogId = 'event-456';
      const options = {
        includeSystemAccess: true,
        sortOrder: 'asc' as const,
      };

      const systemAccessLog = {
        ...mockAccessLog,
        id: 'system-access',
        accessReason: 'system_automated',
      };

      const userAccessLog = {
        ...mockAccessLog,
        id: 'user-access',
        accessReason: 'user_request',
      };

      mockRepository.findByEventLogId = vi.fn().mockResolvedValue([systemAccessLog, userAccessLog]);

      const result = await service.getAuditTrail(eventLogId, options, mockPrincipal);

      expect(mockRepository.findByEventLogId).toHaveBeenCalledWith(eventLogId, mockTenantId);
      expect(result).toHaveLength(2); // Both system and user access
      expect(mockAuthClient.enforcePIIAuditRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockTenantId,
      );
    });

    it('should filter out system access when requested', async () => {
      const eventLogId = 'event-456';
      const options = {
        includeSystemAccess: false,
        sortOrder: 'desc' as const,
      };

      const systemAccessLog = {
        ...mockAccessLog,
        id: 'system-access',
        accessReason: 'system_automated',
      };

      const userAccessLog = {
        ...mockAccessLog,
        id: 'user-access',
        accessReason: 'user_request',
      };

      mockRepository.findByEventLogId = vi.fn().mockResolvedValue([systemAccessLog, userAccessLog]);

      const result = await service.getAuditTrail(eventLogId, options, mockPrincipal);

      expect(result).toHaveLength(1); // Only user access
      expect(result[0].id).toBe('user-access');
    });

    it('should sort audit trail by access time', async () => {
      const eventLogId = 'event-456';
      const options = { sortOrder: 'desc' as const };

      const earlierAccess = {
        ...mockAccessLog,
        id: 'earlier',
        accessedAt: new Date('2024-01-01T10:00:00Z'),
      };

      const laterAccess = {
        ...mockAccessLog,
        id: 'later',
        accessedAt: new Date('2024-01-01T11:00:00Z'),
      };

      mockRepository.findByEventLogId = vi.fn().mockResolvedValue([earlierAccess, laterAccess]);

      const result = await service.getAuditTrail(eventLogId, options, mockPrincipal);

      // Should be sorted in descending order (latest first)
      expect(result[0].id).toBe('later');
      expect(result[1].id).toBe('earlier');
    });
  });

  describe('Risk Assessment', () => {
    it('should calculate risk scores based on field sensitivity', async () => {
      // Test private risk calculation logic through public interface
      const lowSensitivityRequest: CreatePIIAccessLogRequest = {
        eventLogId: 'event-1',
        principalId: 'user-1',
        tenantId: 'tenant-1',
        accessType: 'view',
        piiFields: ['email'], // Lower sensitivity
        accessReason: 'user_request',
        riskScore: 0,
      };

      const highSensitivityRequest: CreatePIIAccessLogRequest = {
        eventLogId: 'event-2',
        principalId: 'user-2',
        tenantId: 'tenant-1',
        accessType: 'view',
        piiFields: ['ssn', 'cardNumber'], // Higher sensitivity
        accessReason: 'admin_access',
        riskScore: 0,
      };

      const context: PIIAccessContext = {
        principalId: 'user-1',
        tenantId: 'tenant-1',
        sessionId: 'session-1',
        ipAddress: '192.168.1.1',
        userAgent: 'Browser',
        accessReason: 'user_request',
        correlationId: 'corr-1',
      };

      // Create logs and compare calculated risk scores
      await service.logAccess(lowSensitivityRequest, context);
      await service.logAccess(highSensitivityRequest, { ...context, principalId: 'user-2' });

      const [lowRiskCall, highRiskCall] = (mockRepository.create as any).mock.calls;

      expect(highRiskCall[0].riskScore).toBeGreaterThan(lowRiskCall[0].riskScore);
    });
  });
});
