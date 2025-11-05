import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CreateLogMessageHandler } from './create-log.handler';
import type { IEventService } from '@domain/interfaces/event-service';
import type { IPIIClassificationService } from '@domain/interfaces/pii-classification-service';
import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import type { CreateLogMessage } from '../schemas/create-log-message.schema';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('CreateLogMessageHandler Integration', () => {
  let handler: CreateLogMessageHandler;
  let mockEventService: IEventService;
  let mockPIIClassificationService: IPIIClassificationService;
  let mockPIIAccessLogService: IPIIAccessLogService;

  const mockMessage: CreateLogMessage = {
    userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    service: 'auth-service',
    eventType: 'userLogin',
    eventData: {
      email: 'user@example.com',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0...',
      sessionToken: 'secret-token-123',
    },
    correlationId: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    sessionId: 'sess-abc',
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0...',
    occurredAt: '2024-01-01T12:00:00Z',
  };

  beforeEach(() => {
    mockEventService = {
      createEventLog: vi.fn().mockResolvedValue({
        id: 'event-log-123',
        tenantId: 'tenant-456',
      }),
    } as any;

    mockPIIClassificationService = {
      classifyEventData: vi.fn().mockResolvedValue({
        eventLogId: '',
        classifications: [
          {
            fieldPath: 'email',
            fieldValue: 'user@example.com',
            piiType: 'email_address',
            sensitivityLevel: 3,
            confidence: 0.95,
            detectionMethod: 'pattern_match',
            maskingStrategy: 'redact',
            ruleId: 'rule-1',
            ruleName: 'Email Detection',
            maskedValue: 'u***@e*****e.com',
          },
          {
            fieldPath: 'session_token',
            fieldValue: 'secret-token-123',
            piiType: 'authentication_token',
            sensitivityLevel: 5,
            confidence: 1.0,
            detectionMethod: 'field_name_match',
            maskingStrategy: 'redact',
            ruleId: 'rule-2',
            ruleName: 'Token Detection',
            maskedValue: '***************',
          },
        ],
        totalPIIFields: 2,
        highestSensitivityLevel: 5,
        complianceFlags: {
          gdpr: { hasPII: true, hasHighSensitivity: true },
          ccpa: { hasPersonalInfo: true },
        },
        classifiedAt: new Date(),
      }),
    } as any;

    mockPIIAccessLogService = {
      logAccess: vi.fn().mockResolvedValue({
        id: 'access-log-123',
        eventLogId: 'event-log-123',
      }),
    } as any;
  });

  describe('PII Integration Scenarios', () => {
    it('should successfully process message with PII classification and access logging', async () => {
      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      // Verify PII classification was called
      expect(mockPIIClassificationService.classifyEventData).toHaveBeenCalledWith(
        {
          eventData: mockMessage.eventData,
          service: mockMessage.service,
          eventType: mockMessage.eventType,
          tenantId: mockMessage.tenantId,
          correlationId: mockMessage.correlationId,
        },
        mockMessage.correlationId,
      );

      // Verify event creation with PII metadata
      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.objectContaining({
          piiClassification: {
            totalPIIFields: 2,
            highestSensitivityLevel: 5,
            complianceFlags: expect.any(Object),
            classifiedAt: expect.any(Date),
          },
        }),
        expect.any(Object),
      );

      // Verify PII access logging
      expect(mockPIIAccessLogService.logAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          eventLogId: 'event-log-123',
          accessType: 'view',
          piiFields: ['email', 'session_token'],
          accessReason: 'system_event_processing',
          riskScore: expect.any(Number),
        }),
        expect.objectContaining({
          principalId: expect.any(String),
          tenantId: mockMessage.tenantId,
          accessReason: 'system_event_processing',
        }),
      );
    });

    it('should handle PII classification failure gracefully', async () => {
      mockPIIClassificationService.classifyEventData = vi
        .fn()
        .mockRejectedValue(new Error('Classification service unavailable'));

      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      // Should not throw despite PII classification failure
      await expect(handler.handle(mockMessage)).resolves.not.toThrow();

      // Event should still be created without PII metadata
      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.not.objectContaining({
          piiClassification: expect.any(Object),
        }),
        expect.any(Object),
      );

      // PII access logging should not be called
      expect(mockPIIAccessLogService.logAccess).not.toHaveBeenCalled();
    });

    it('should handle PII access logging failure gracefully', async () => {
      mockPIIAccessLogService.logAccess = vi
        .fn()
        .mockRejectedValue(new Error('Access log service unavailable'));

      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      // Should not throw despite access logging failure
      await expect(handler.handle(mockMessage)).resolves.not.toThrow();

      // Event should still be created with PII metadata
      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.objectContaining({
          piiClassification: expect.any(Object),
        }),
        expect.any(Object),
      );
    });

    it('should work without optional PII services', async () => {
      handler = new CreateLogMessageHandler(mockEventService, {
        systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
        systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
      }); // No PII services

      await handler.handle(mockMessage);

      // Event should be created without PII processing
      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.not.objectContaining({
          piiClassification: expect.any(Object),
        }),
        expect.any(Object),
      );
    });

    it('should skip PII access logging when no PII is detected', async () => {
      mockPIIClassificationService.classifyEventData = vi.fn().mockResolvedValue({
        eventLogId: '',
        classifications: [], // No PII detected
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      // PII access logging should not be called when no PII detected
      expect(mockPIIAccessLogService.logAccess).not.toHaveBeenCalled();
    });

    it('should calculate appropriate risk scores for system processing', async () => {
      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      const [[accessLogRequest]] = (mockPIIAccessLogService.logAccess as any).mock.calls;

      // Risk score should be calculated appropriately for system access
      expect(accessLogRequest.riskScore).toBeGreaterThan(0);
      expect(accessLogRequest.riskScore).toBeLessThan(100);

      // Should reflect the high sensitivity level (5) and multiple PII fields (2)
      expect(accessLogRequest.riskScore).toBeGreaterThan(40); // Base (20) + sensitivity (30) + volume (10)
    });

    it('should handle missing correlation ID gracefully', async () => {
      const messageWithoutCorrelation = { ...mockMessage, correlationId: undefined };

      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(messageWithoutCorrelation);

      // Should provide empty string for missing correlation ID
      expect(mockPIIClassificationService.classifyEventData).toHaveBeenCalledWith(
        expect.objectContaining({
          correlationId: '',
        }),
        undefined,
      );
    });

    it('should log processing metrics for monitoring', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {
        /* empty */
      });

      handler = new CreateLogMessageHandler(
        mockEventService,
        {
          systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
          systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      // Should log processing completion with metrics
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_completed',
          piiFieldsDetected: 2,
          highestSensitivityLevel: 5,
          processingTimeMs: expect.any(Number),
        }),
      );

      consoleSpy.mockRestore();
    });
  });

  describe('Error Handling', () => {
    it('should log processing failure and re-throw errors', async () => {
      mockEventService.createEventLog = vi.fn().mockRejectedValue(new Error('Database error'));

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        /* empty */
      });

      handler = new CreateLogMessageHandler(mockEventService, {
        systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
        systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
      });

      await expect(handler.handle(mockMessage)).rejects.toThrow('Database error');

      // Should log processing failure
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_failed',
          error: 'Database error',
          processingTimeMs: expect.any(Number),
        }),
      );

      consoleErrorSpy.mockRestore();
    });

    it('should validate message format', async () => {
      const invalidMessage = { invalid: 'message' };

      handler = new CreateLogMessageHandler(mockEventService, {
        systemTenantId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
        systemUserId: new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
      });

      await expect(handler.handle(invalidMessage)).rejects.toThrow(/Invalid message format/);
    });
  });
});
