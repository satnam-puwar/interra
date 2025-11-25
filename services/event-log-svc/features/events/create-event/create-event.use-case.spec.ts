import type { EventLog } from '@domain/entities/event-log.entity';
import type { PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import type { IPIIClassifier, IPIIHandler } from '@domain/interfaces';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz/src/authorization-service.types';
import { BadValueError } from '@intterra/errors';
import type { Ctx, EventContext } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import {
  createMockAuthorizationService,
  createMockEventLogRepository,
  createMockLogger,
  createMockPiiClassificationService,
  createMockPiiHandler,
  createMockPrincipal,
  tenant1Id,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateEvent, type Deps, type Request } from './create-event.use-case';

describe('CreateEvent Use Case', () => {
  let useCase: CreateEvent;
  let mockEventLogRepository: MockedObject<IEventLogRepository>;
  let mockPIIClassifier: MockedObject<IPIIClassifier>;
  let mockPIIHandler: MockedObject<IPIIHandler>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const systemUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const systemTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

  beforeEach(() => {
    vi.clearAllMocks();

    mockEventLogRepository = createMockEventLogRepository();
    mockPIIClassifier = createMockPiiClassificationService();
    mockPIIHandler = createMockPiiHandler();
    mockAuthorizationService = createMockAuthorizationService();

    mockPrincipal = createMockPrincipal({
      userId: systemUserId,
      tenantId: systemTenantId,
    });

    mockCtx = {
      principal: mockPrincipal,
      resolvedTenantId: systemTenantId,
      logger: createMockLogger(),
      events: {
        ctx: {} as EventContext,
        add: vi.fn(),
        recordedEvents: [],
      },
    };

    const deps: Deps = {
      eventLogRepository: mockEventLogRepository,
      piiClassifier: mockPIIClassifier,
      piiHandler: mockPIIHandler,
      authorizationService: mockAuthorizationService,
    };

    useCase = new CreateEvent(deps);
  });

  describe('Basic Message Processing', () => {
    const validRequest: Request = {
      userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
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

    it('should process valid request successfully', async () => {
      const mockEventLog: EventLog = {
        id: new UUID('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        userId: new UUID(validRequest.userId),
        tenantId: new UUID(validRequest.tenantId),
        service: validRequest.service,
        eventType: validRequest.eventType,
        eventData: validRequest.eventData,
        correlationId: validRequest.correlationId,
        sessionId: validRequest.sessionId,
        ipAddress: validRequest.ipAddress,
        userAgent: validRequest.userAgent,
        occurredAt: new Date(validRequest.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockResolvedValue(mockEventLog);
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        expect.objectContaining({
          kind: 'event-log',
          tenant: expect.any(UUID),
        }),
        'fine',
      );

      expect(mockEventLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
          service: validRequest.service,
          eventType: validRequest.eventType,
          eventData: validRequest.eventData,
          correlationId: validRequest.correlationId,
          sessionId: validRequest.sessionId,
          ipAddress: validRequest.ipAddress,
          userAgent: validRequest.userAgent,
          occurredAt: expect.any(Date),
          createdBy: 'service-bus-processor',
        }),
      );
    });

    it('should handle optional fields', async () => {
      const minimalRequest: Request = {
        userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        service: 'identity-svc',
        eventType: 'user.login',
        occurredAt: '2025-09-29T10:15:30Z',
      };

      const mockEventLog: EventLog = {
        id: new UUID(),
        userId: new UUID(minimalRequest.userId),
        tenantId: new UUID(minimalRequest.tenantId),
        service: minimalRequest.service,
        eventType: minimalRequest.eventType,
        occurredAt: new Date(minimalRequest.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockResolvedValue(mockEventLog);

      await useCase.handle(mockCtx, minimalRequest);

      expect(mockEventLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          correlationId: undefined,
          sessionId: undefined,
          ipAddress: undefined,
          userAgent: undefined,
          eventData: undefined,
        }),
      );

      // PII classification should not be called when eventData is undefined
      expect(mockPIIClassifier.classifyEventData).not.toHaveBeenCalled();
    });

    it('should validate request format and reject invalid requests', async () => {
      const invalidRequest = {
        userId: 'invalid-uuid',
        tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        service: 'identity-svc',
        // missing required fields
      } as any;

      await expect(useCase.handle(mockCtx, invalidRequest)).rejects.toThrow(BadValueError);
      await expect(useCase.handle(mockCtx, invalidRequest)).rejects.toThrow(/Invalid message format/);

      expect(mockEventLogRepository.create).not.toHaveBeenCalled();
    });

    it('should re-throw service errors for retry logic', async () => {
      const error = new Error('Database connection failed');
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockRejectedValue(error);
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('Database connection failed');
    });

    it('should log processing metrics on success', async () => {
      const mockEventLog: EventLog = {
        id: new UUID('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
        userId: new UUID(validRequest.userId),
        tenantId: new UUID(validRequest.tenantId),
        service: validRequest.service,
        eventType: validRequest.eventType,
        eventData: validRequest.eventData,
        occurredAt: new Date(validRequest.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockResolvedValue(mockEventLog);
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await useCase.handle(mockCtx, validRequest);

      expect(mockCtx.logger.info).toHaveBeenCalledWith(
        'Event processing metrics logged',
        expect.objectContaining({
          event: 'message_processing_completed',
          eventLogId: mockEventLog.id,
          tenantId: validRequest.tenantId,
          service: validRequest.service,
          eventType: validRequest.eventType,
          processingTimeMs: expect.any(Number),
          piiFieldsDetected: 0,
          highestSensitivityLevel: 0,
        }),
      );
    });

    it('should log processing failure and re-throw errors', async () => {
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockRejectedValue(new Error('Database error'));
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('Database error');

      expect(mockCtx.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to process create event log message'),
        expect.objectContaining({
          error: 'Database error',
          processingTimeMs: expect.any(Number),
        }),
      );
    });
  });

  describe('PII Classification Integration', () => {
    const requestWithPII: Request = {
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
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockResolvedValue({
        id: new UUID(),
        tenantId: tenant1Id,
        userId: new UUID(requestWithPII.userId),
        service: requestWithPII.service,
        eventType: requestWithPII.eventType,
        eventData: requestWithPII.eventData,
        occurredAt: new Date(requestWithPII.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      } as EventLog);

      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [
          {
            fieldPath: 'email',
            fieldValue: 'user@example.com',
            piiType: 'email',
            sensitivityLevel: 3,
            confidence: 0.95,
            detectionMethod: 'regex',
            maskingStrategy: 'redact',
            ruleId: new UUID().attributes.value,
            ruleName: 'Email Detection',
            maskedValue: 'u***@e*****e.com',
          },
          {
            fieldPath: 'sessionToken',
            fieldValue: 'secret-token-123',
            piiType: 'other',
            sensitivityLevel: 5,
            confidence: 1.0,
            detectionMethod: 'format',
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

      mockPIIHandler.logAccess.mockResolvedValue({
        id: new UUID(),
        eventLogId: new UUID(),
      } as PIIAccessLog);
    });

    it('should successfully process request with PII classification and access logging', async () => {
      await useCase.handle(mockCtx, requestWithPII);

      // Verify PII classification was called
      expect(mockPIIClassifier.classifyEventData).toHaveBeenCalledWith(
        {
          eventData: requestWithPII.eventData,
          service: requestWithPII.service,
          eventType: requestWithPII.eventType,
          tenantId: requestWithPII.tenantId,
          correlationId: requestWithPII.correlationId,
        },
        requestWithPII.correlationId,
      );

      // Verify event creation with PII metadata
      expect(mockEventLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          piiClassification: {
            totalPIIFields: 2,
            highestSensitivityLevel: 5,
            complianceFlags: expect.any(Object),
            classifiedAt: expect.any(Date),
          },
        }),
      );

      // Verify PII access logging
      expect(mockPIIHandler.logAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          eventLogId: expect.any(UUID),
          accessType: 'view',
          piiFields: ['email', 'sessionToken'],
          accessReason: 'system_event_processing',
          principalId: systemUserId,
          tenantId: expect.any(UUID),
        }),
      );
    });

    it('should handle PII classification failure gracefully', async () => {
      mockPIIClassifier.classifyEventData.mockRejectedValue(new Error('Classification service unavailable'));

      // Should not throw despite PII classification failure
      await expect(useCase.handle(mockCtx, requestWithPII)).resolves.not.toThrow();

      // Event should still be created without PII metadata
      expect(mockEventLogRepository.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          piiClassification: expect.any(Object),
        }),
      );

      // PII access logging should not be called
      expect(mockPIIHandler.logAccess).not.toHaveBeenCalled();

      // Should log warning
      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('PII classification failed'),
        expect.objectContaining({
          error: 'Classification service unavailable',
        }),
      );
    });

    it('should handle PII access logging failure gracefully', async () => {
      mockPIIHandler.logAccess.mockRejectedValue(new Error('Access log service unavailable'));

      // Should not throw despite access logging failure
      await expect(useCase.handle(mockCtx, requestWithPII)).resolves.not.toThrow();

      // Event should still be created with PII metadata
      expect(mockEventLogRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          piiClassification: expect.any(Object),
        }),
      );

      // Should log warning
      expect(mockCtx.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('PII access logging failed'),
        expect.objectContaining({
          error: 'Access log service unavailable',
        }),
      );
    });

    it('should skip PII access logging when no PII is detected', async () => {
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [], // No PII detected
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await useCase.handle(mockCtx, requestWithPII);

      // PII access logging should not be called when no PII detected
      expect(mockPIIHandler.logAccess).not.toHaveBeenCalled();
    });

    it('should handle missing correlation ID gracefully', async () => {
      const request = {
        ...requestWithPII,
        correlationId: undefined,
      };

      await useCase.handle(mockCtx, request);

      // Should provide empty string for missing correlation ID
      expect(mockPIIClassifier.classifyEventData).toHaveBeenCalledWith(
        expect.objectContaining({
          correlationId: '',
        }),
        undefined,
      );
    });

    it('should skip PII classification when eventData is null or undefined', async () => {
      const requestWithoutEventData = { ...requestWithPII, eventData: undefined };

      await useCase.handle(mockCtx, requestWithoutEventData);

      // PII classification should not be called
      expect(mockPIIClassifier.classifyEventData).not.toHaveBeenCalled();
    });

    it('should log PII processing metrics on completion', async () => {
      await useCase.handle(mockCtx, requestWithPII);

      // Should log PII classification completion
      expect(mockCtx.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('PII classification completed'),
        expect.objectContaining({
          totalPIIFields: 2,
          highestSensitivityLevel: 5,
        }),
      );

      // Should log PII access logging
      expect(mockCtx.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('PII access logged for event'),
        expect.objectContaining({
          totalPIIFields: 2,
        }),
      );

      // Should log overall metrics with PII details
      expect(mockCtx.logger.info).toHaveBeenCalledWith(
        'Event processing metrics logged',
        expect.objectContaining({
          event: 'message_processing_completed',
          piiFieldsDetected: 2,
          highestSensitivityLevel: 5,
        }),
      );
    });
  });

  describe('Authorization', () => {
    const validRequest: Request = {
      userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      service: 'identity-svc',
      eventType: 'user.login',
      eventData: { test: 'data' },
      occurredAt: '2025-09-29T10:15:30Z',
    };

    it('should enforce authorization before creating event', async () => {
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockResolvedValue({
        id: new UUID(),
        userId: new UUID(validRequest.userId),
        tenantId: new UUID(validRequest.tenantId),
        service: validRequest.service,
        eventType: validRequest.eventType,
        occurredAt: new Date(validRequest.occurredAt),
        createdAt: new Date(),
        createdBy: 'service-bus-processor',
      } as EventLog);
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        expect.objectContaining({
          kind: 'event-log',
          uri: expect.stringContaining('event'),
          tenant: expect.any(UUID),
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });

    it('should throw error when authorization fails', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new Error('Forbidden'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('Forbidden');

      // Should not create event when authorization fails
      expect(mockEventLogRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    const mockRequest: Request = {
      userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      tenantId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      service: 'auth-service',
      eventType: 'userLogin',
      eventData: { test: 'data' },
      occurredAt: '2024-01-01T12:00:00Z',
    };

    it('should validate request format and reject invalid requests', async () => {
      const invalidRequest = { invalid: 'request' } as any;

      await expect(useCase.handle(mockCtx, invalidRequest)).rejects.toThrow(BadValueError);
      await expect(useCase.handle(mockCtx, invalidRequest)).rejects.toThrow(/Invalid message format/);

      expect(mockEventLogRepository.create).not.toHaveBeenCalled();
    });

    it('should log error details on validation failure', async () => {
      const invalidRequest = { invalid: 'request' } as any;

      await expect(useCase.handle(mockCtx, invalidRequest)).rejects.toThrow();

      expect(mockCtx.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to process create event log message'),
        expect.objectContaining({
          error: expect.stringContaining('Invalid message format'),
        }),
      );
    });

    it('should re-throw errors to trigger retry logic', async () => {
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.create.mockRejectedValue(new Error('Transient database error'));
      mockPIIClassifier.classifyEventData.mockResolvedValue({
        eventLogId: '',
        classifications: [],
        totalPIIFields: 0,
        highestSensitivityLevel: 0,
        complianceFlags: {},
        classifiedAt: new Date(),
      });

      await expect(useCase.handle(mockCtx, mockRequest)).rejects.toThrow('Transient database error');
    });

    it('should handle invalid UUID format in request', async () => {
      const requestWithInvalidUUID = {
        ...mockRequest,
        userId: 'not-a-valid-uuid',
      };

      await expect(useCase.handle(mockCtx, requestWithInvalidUUID)).rejects.toThrow(BadValueError);
    });

    it('should handle invalid date format in occurredAt', async () => {
      const requestWithInvalidDate = {
        ...mockRequest,
        occurredAt: 'not-a-date',
      };

      await expect(useCase.handle(mockCtx, requestWithInvalidDate)).rejects.toThrow(BadValueError);
    });
  });
});
