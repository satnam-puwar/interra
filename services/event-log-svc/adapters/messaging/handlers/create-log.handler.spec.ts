import type { EventLog } from '@domain/entities/event-log.entity';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IEventService } from '@domain/interfaces/event-service';
import type { CreateLogMessage } from '../schemas/create-log-message.schema';
import { CreateLogMessageHandler } from './create-log.handler';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('CreateLogMessageHandler', () => {
  let handler: CreateLogMessageHandler;
  let mockEventService: MockedObject<IEventService>;

  beforeEach(() => {
    mockEventService = {
      getEvents: vi.fn(),
      getEventById: vi.fn(),
      getAggregations: vi.fn(),
      createEventLog: vi.fn(),
    };

    handler = new CreateLogMessageHandler(mockEventService, {
      systemUserId: new UUID(),
      systemTenantId: new UUID(),
    });
  });

  describe('handle', () => {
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
          userId: expect.any(Object),
          tenantId: expect.any(Object),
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

      await expect(handler.handle(invalidMessage)).rejects.toThrow('Invalid message format');

      expect(mockEventService.createEventLog).not.toHaveBeenCalled();
    });

    it('should re-throw service errors for retry logic', async () => {
      const error = new Error('Database connection failed');
      mockEventService.createEventLog.mockRejectedValue(error);

      await expect(handler.handle(validMessage)).rejects.toThrow('Database connection failed');
    });
  });
});
