// TODO - move these tests to the events/create-event/create-event.usecase.spec.ts file once the handler is deprecated
import type { EventLog } from '@domain/entities/event-log.entity';
import type { IEventService, IPIIAccessLogService, IPIIClassificationService } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateLogMessage } from '../../../features/events/create-event/create-log-message.schema';
import { CreateLogMessageHandler } from './create-log.handler';

describe('CreateLogMessageHandler', () => {
  let handler: CreateLogMessageHandler;
  let mockEventService: MockedObject<IEventService>;
  let mockPIIClassificationService: IPIIClassificationService;
  let mockPIIAccessLogService: IPIIAccessLogService;
  let consoleLogSpy: any;
  let consoleErrorSpy: any;
  let consoleWarnSpy: any;

  const systemUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const systemTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

  beforeEach(() => {
    vi.clearAllMocks();

    mockEventService = {
      getEvents: vi.fn(),
      getEventById: vi.fn(),
      getAggregations: vi.fn(),
      createEventLog: vi.fn(),
    };

    mockPIIClassificationService = {
      classifyEventData: vi.fn(),
    } as any;

    mockPIIAccessLogService = {
      logAccess: vi.fn(),
    } as any;

    // Mock console methods
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  describe('Basic Message Processing', () => {
    const validMessage: CreateLogMessage = {
      userId: new UUID().attributes.value,
      tenantId: new UUID().attributes.value,
      service: 'identity-svc',
      eventType: 'user.login',
      eventData: {
        loginMethod: 'password',
        success: true,
      },
      correlationId: '123e4567-e89b-12d3-a456-426614174000',
      sessionId: 'sess_abc123def456',
      ipAddress: '192.168.1.100',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      occurredAt: '2025-09-29T10:15:30Z',
    };

    beforeEach(() => {
      handler = new CreateLogMessageHandler(mockEventService, {
        systemUserId,
        systemTenantId,
      });
    });

    it('should process valid message successfully', async () => {
      const mockEventLog: EventLog = {
        id: 'created-event-id',
        ...validMessage,
        userId: validMessage.userId,
        tenantId: validMessage.tenantId,
        eventType: validMessage.eventType,
        eventData: validMessage.eventData,
        correlationId: validMessage.correlationId,
        sessionId: validMessage.sessionId,
        ipAddress: validMessage.ipAddress,
        userAgent: validMessage.userAgent,
        occurredAt: new Date(validMessage.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      };

      mockEventService.createEventLog.mockResolvedValue(mockEventLog);

      await handler.handle(validMessage);

      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: validMessage.userId,
          tenantId: validMessage.tenantId,
          service: validMessage.service,
          eventType: validMessage.eventType,
          eventData: validMessage.eventData,
          correlationId: validMessage.correlationId,
          sessionId: validMessage.sessionId,
          ipAddress: validMessage.ipAddress,
          userAgent: validMessage.userAgent,
          occurredAt: new Date(validMessage.occurredAt),
          createdBy: 'service-bus-processor',
        }),
        expect.objectContaining({
          authenticated: true,
          userId: systemUserId,
          tenantId: systemTenantId,
        }),
      );
    });

    it('should handle optional fields', async () => {
      const minimalMessage = {
        userId: new UUID().attributes.value,
        tenantId: new UUID().attributes.value,
        service: 'identity-svc',
        eventType: 'user.login',
        eventData: {},
        occurredAt: '2025-09-29T10:15:30Z',
      };

      const mockEventLog = {
        id: 'created-event-id',
        ...minimalMessage,
        userId: minimalMessage.userId,
        tenantId: minimalMessage.tenantId,
        eventType: minimalMessage.eventType,
        eventData: minimalMessage.eventData,
        occurredAt: new Date(minimalMessage.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      };

      mockEventService.createEventLog.mockResolvedValue(mockEventLog);

      await handler.handle(minimalMessage);

      expect(mockEventService.createEventLog).toHaveBeenCalledWith(
        expect.objectContaining({
          correlationId: undefined,
          sessionId: undefined,
          ipAddress: undefined,
          userAgent: undefined,
        }),
        expect.any(Object),
      );
    });

    it('should validate message format', async () => {
      const invalidMessage = {
        userId: 'invalid-uuid',
        tenantId: '987fcdeb-51d2-43f8-b123-123456789abc',
        service: 'identity-svc',
        // missing required fields
      };

      await expect(handler.handle(invalidMessage)).rejects.toThrow(/Invalid message format/);

      expect(mockEventService.createEventLog).not.toHaveBeenCalled();
    });

    it('should re-throw service errors for retry logic', async () => {
      const error = new Error('Database connection failed');
      mockEventService.createEventLog.mockRejectedValue(error);

      await expect(handler.handle(validMessage)).rejects.toThrow('Database connection failed');
    });

    it('should log processing metrics on success', async () => {
      const mockEventLog = {
        id: 'created-event-id',
        tenantId: validMessage.tenantId,
      } as EventLog;

      mockEventService.createEventLog.mockResolvedValue(mockEventLog);

      await handler.handle(validMessage);

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_completed',
          eventLogId: 'created-event-id',
          tenantId: validMessage.tenantId,
          service: validMessage.service,
          eventType: validMessage.eventType,
          processingTimeMs: expect.any(Number),
          piiFieldsDetected: 0,
          highestSensitivityLevel: 0,
        }),
      );
    });

    it('should log processing failure and re-throw errors', async () => {
      mockEventService.createEventLog.mockRejectedValue(new Error('Database error'));

      await expect(handler.handle(validMessage)).rejects.toThrow('Database error');

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_failed',
          error: 'Database error',
          processingTimeMs: expect.any(Number),
        }),
      );
    });
  });

  describe('PII Classification Integration', () => {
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
      mockEventService.createEventLog.mockResolvedValue({
        id: 'event-log-123',
        tenantId: 'tenant-456',
      } as any);

      mockPIIClassificationService.classifyEventData = vi.fn().mockResolvedValue({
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
            ruleId: new UUID().attributes.value,
            ruleName: 'Email Detection',
            maskedValue: 'u***@e*****e.com',
          },
          {
            fieldPath: 'sessionToken',
            fieldValue: 'secret-token-123',
            piiType: 'authentication_token',
            sensitivityLevel: 5,
            confidence: 1.0,
            detectionMethod: 'field_name_match',
            maskingStrategy: 'redact',
            ruleId: new UUID().attributes.value,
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
      });

      mockPIIAccessLogService.logAccess = vi.fn().mockResolvedValue({
        id: 'access-log-123',
        eventLogId: 'event-log-123',
      });
    });

    it('should successfully process message with PII classification and access logging', async () => {
      handler = new CreateLogMessageHandler(
        mockEventService,
        { systemTenantId, systemUserId },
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
          piiFields: ['email', 'sessionToken'],
          accessReason: 'system_event_processing',
          riskScore: expect.any(Number),
        }),
        expect.objectContaining({
          principalId: systemUserId.attributes.value,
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
        { systemTenantId, systemUserId },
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

      // Should log warning
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('PII classification failed'),
        expect.any(Error),
      );
    });

    it('should handle PII access logging failure gracefully', async () => {
      mockPIIAccessLogService.logAccess = vi.fn().mockRejectedValue(new Error('Access log service unavailable'));

      handler = new CreateLogMessageHandler(
        mockEventService,
        { systemTenantId, systemUserId },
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

      // Should log warning
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('PII access logging failed'),
        expect.any(Error),
      );
    });

    it('should work without optional PII services', async () => {
      handler = new CreateLogMessageHandler(mockEventService, { systemTenantId, systemUserId });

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
        { systemTenantId, systemUserId },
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
        { systemTenantId, systemUserId },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      const [[accessLogRequest]] = (mockPIIAccessLogService.logAccess as any).mock.calls;

      // Risk score should be calculated appropriately for system access
      expect(accessLogRequest.riskScore).toBeGreaterThan(0);
      expect(accessLogRequest.riskScore).toBeLessThan(100);

      // Should reflect the high sensitivity level (5) and multiple PII fields (2)
      // Base (20) + sensitivity (30) + volume (10) = 60
      expect(accessLogRequest.riskScore).toBe(60);
    });

    it('should handle missing correlation ID gracefully', async () => {
      const messageWithoutCorrelation = { ...mockMessage, correlationId: undefined };

      handler = new CreateLogMessageHandler(
        mockEventService,
        { systemTenantId, systemUserId },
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

    it('should skip PII classification when eventData is null or undefined', async () => {
      const messageWithoutEventData = { ...mockMessage, eventData: undefined };

      handler = new CreateLogMessageHandler(
        mockEventService,
        { systemTenantId, systemUserId },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(messageWithoutEventData);

      // PII classification should not be called
      expect(mockPIIClassificationService.classifyEventData).not.toHaveBeenCalled();
    });

    it('should log PII processing metrics on completion', async () => {
      handler = new CreateLogMessageHandler(
        mockEventService,
        { systemTenantId, systemUserId },
        mockPIIClassificationService,
        mockPIIAccessLogService,
      );

      await handler.handle(mockMessage);

      // Should log PII classification completion
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('PII classification completed'));

      // Should log PII access logging
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('PII access logged'));

      // Should log overall metrics with PII details
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_completed',
          piiFieldsDetected: 2,
          highestSensitivityLevel: 5,
        }),
      );
    });
  });

  describe('Error Handling', () => {
    const mockMessage: CreateLogMessage = {
      userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      service: 'auth-service',
      eventType: 'userLogin',
      eventData: { test: 'data' },
      occurredAt: '2024-01-01T12:00:00Z',
    };

    beforeEach(() => {
      handler = new CreateLogMessageHandler(mockEventService, { systemTenantId, systemUserId });
    });

    it('should validate message format and reject invalid messages', async () => {
      const invalidMessage = { invalid: 'message' };

      await expect(handler.handle(invalidMessage)).rejects.toThrow(/Invalid message format/);

      expect(mockEventService.createEventLog).not.toHaveBeenCalled();
    });

    it('should log error details on validation failure', async () => {
      const invalidMessage = { invalid: 'message' };

      await expect(handler.handle(invalidMessage)).rejects.toThrow();

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'message_processing_failed',
        }),
      );
    });

    it('should re-throw errors to trigger Service Bus retry logic', async () => {
      mockEventService.createEventLog.mockRejectedValue(new Error('Transient database error'));

      await expect(handler.handle(mockMessage)).rejects.toThrow('Transient database error');
    });
  });
});
