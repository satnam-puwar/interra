import type { EventLog } from '@domain/entities/event-log.entity';
import type { IPIIHandler } from '@domain/interfaces/pii-handler.interface';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError, NotFoundError } from '@intterra/errors';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import { createPinoLoggingContext } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import {
  createMockAuthorizationService,
  createMockEventLogRepository,
  createMockPiiHandler,
  createMockPrincipal,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GetEvent } from './get-event.use-case';
import { makeGetEvent } from './get-event.use-case';

function createMockEventLog(overrides: Partial<EventLog> = {}): EventLog {
  return {
    id: new UUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    service: 'identity-svc',
    eventType: 'user.login',
    eventData: { ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' },
    correlationId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0',
    occurredAt: new Date('2024-01-15T10:30:00Z'),
    createdAt: new Date('2024-01-15T10:30:01Z'),
    createdBy: user1Id.attributes.value,
    ...overrides,
  };
}

describe('GetEvent', () => {
  let useCase: GetEvent;
  let eventLogRepository: MockedObject<IEventLogRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let piiHandler: MockedObject<IPIIHandler>;
  let principal: Principal;
  let ctx: Ctx;

  beforeEach(() => {
    eventLogRepository = createMockEventLogRepository();
    authorizationService = createMockAuthorizationService();
    piiHandler = createMockPiiHandler();

    useCase = makeGetEvent({
      eventLogRepository,
      authorizationService,
      piiHandler,
    });

    principal = createMockPrincipal();
    const resolvedTenantId = tenant1Id;
    const logger = createPinoLoggingContext();
    const eventCtx = {
      service: SERVICE_NAME,
      userId: principal.userId,
      tenantId: resolvedTenantId,
      occurredAt: new Date().toISOString(),
    };
    const events = createEventLoggingContext(eventCtx);

    ctx = {
      principal,
      resolvedTenantId,
      ...logger,
      ...events,
    };
  });

  describe('handle', () => {
    it('should return event when found with default masked PII level', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });
      const maskedEvent = { ...mockEvent, eventData: { ipAddress: '***', userAgent: '***' } };

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(maskedEvent);

      const result = await useCase.handle(ctx, { id: eventId });

      expect(result).toEqual({ event: maskedEvent });
      expect(authorizationService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'read',
        {
          kind: 'event-log',
          id: eventId.attributes.value,
          uri: `tenant/${tenant1Id.attributes.value}/event/${eventId.attributes.value}`,
          tenant: tenant1Id,
          service: SERVICE_NAME,
        },
        'fine',
      );
      expect(eventLogRepository.findById).toHaveBeenCalledWith(eventId, tenant1Id);
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'masked');
    });

    it('should return event with masked PII level when explicitly specified', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });
      const maskedEvent = { ...mockEvent, eventData: { ipAddress: '***', userAgent: '***' } };

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(maskedEvent);

      const result = await useCase.handle(ctx, { id: eventId, piiLevel: 'masked' });

      expect(result).toEqual({ event: maskedEvent });
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'masked');
    });

    it('should return event with partial PII level', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });
      const partialEvent = { ...mockEvent, eventData: { ipAddress: '192.168.***', userAgent: 'Mozilla/***' } };

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(partialEvent);

      const result = await useCase.handle(ctx, { id: eventId, piiLevel: 'partial' });

      expect(result).toEqual({ event: partialEvent });
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'partial');
    });

    it('should return event with decrypted PII level', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });
      const decryptedEvent = { ...mockEvent, eventData: { ipAddress: '192.168.1.1', userAgent: 'Mozilla/5.0' } };

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(decryptedEvent);

      const result = await useCase.handle(ctx, { id: eventId, piiLevel: 'decrypted' });

      expect(result).toEqual({ event: decryptedEvent });
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'decrypted');
    });

    it('should throw NotFoundError when event does not exist', async () => {
      const eventId = new UUID();

      eventLogRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(ctx, { id: eventId })).rejects.toThrow(NotFoundError);
      await expect(useCase.handle(ctx, { id: eventId })).rejects.toThrow(
        `Event with ID ${eventId.attributes.value} not found`,
      );

      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
      expect(eventLogRepository.findById).toHaveBeenCalledWith(eventId, tenant1Id);
      expect(piiHandler.applyPIIHandling).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      const eventId = new UUID();

      authorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to read this event'),
      );

      await expect(useCase.handle(ctx, { id: eventId })).rejects.toThrow(ForbiddenError);
      expect(eventLogRepository.findById).not.toHaveBeenCalled();
      expect(piiHandler.applyPIIHandling).not.toHaveBeenCalled();
    });

    it('should enforce tenant isolation by using resolved tenant ID', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId, tenantId: tenant1Id });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      await useCase.handle(ctx, { id: eventId });

      // Should use ctx.resolvedTenantId for the query
      expect(eventLogRepository.findById).toHaveBeenCalledWith(eventId, tenant1Id);
    });

    it('should handle events with PII classification metadata', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({
        id: eventId,
        piiClassification: [
          {
            field: 'ipAddress',
            level: 'direct',
            category: 'network',
            maskingStrategy: 'hash',
            confidence: 0.95,
            autoEncrypted: true,
          },
        ],
      });
      const maskedEvent = { ...mockEvent };

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(maskedEvent);

      const result = await useCase.handle(ctx, { id: eventId });

      expect(result.event).toEqual(maskedEvent);
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'masked');
    });

    it('should handle events with encryption metadata', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({
        id: eventId,
        encryptionMetadata: {
          encryptedFields: ['eventData.ssn', 'eventData.creditCard'],
          keyVersion: 'v1',
          algorithm: 'A256GCM',
          tenantId: tenant1Id,
          encryptedAt: new Date('2024-01-15T10:30:00Z'),
        },
      });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      const result = await useCase.handle(ctx, { id: eventId, piiLevel: 'decrypted' });

      expect(result.event).toEqual(mockEvent);
      expect(piiHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'decrypted');
    });

    it('should handle events with correlation and session IDs', async () => {
      const eventId = new UUID();
      const correlationId = crypto.randomUUID();
      const sessionId = crypto.randomUUID();
      const mockEvent = createMockEventLog({
        id: eventId,
        correlationId,
        sessionId,
      });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      const result = await useCase.handle(ctx, { id: eventId });

      expect(result.event.correlationId).toBe(correlationId);
      expect(result.event.sessionId).toBe(sessionId);
    });

    it('should handle events with optional fields undefined', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({
        id: eventId,
        eventData: undefined,
        correlationId: undefined,
        sessionId: undefined,
        ipAddress: undefined,
        userAgent: undefined,
        piiClassification: undefined,
        encryptionMetadata: undefined,
        dataRetentionPolicyId: undefined,
      });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      const result = await useCase.handle(ctx, { id: eventId });

      expect(result.event).toEqual(mockEvent);
      expect(result.event.eventData).toBeUndefined();
      expect(result.event.correlationId).toBeUndefined();
      expect(result.event.piiClassification).toBeUndefined();
    });

    it('should handle repository errors gracefully', async () => {
      const eventId = new UUID();
      const repositoryError = new Error('Database connection failed');

      eventLogRepository.findById.mockRejectedValue(repositoryError);

      await expect(useCase.handle(ctx, { id: eventId })).rejects.toThrow('Database connection failed');
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
      expect(piiHandler.applyPIIHandling).not.toHaveBeenCalled();
    });

    it('should handle PII handler errors gracefully', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });
      const piiError = new Error('PII processing failed');

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockImplementation(() => {
        throw piiError;
      });

      await expect(useCase.handle(ctx, { id: eventId })).rejects.toThrow('PII processing failed');
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
      expect(eventLogRepository.findById).toHaveBeenCalled();
    });
  });

  describe('enforceEventRead', () => {
    it('should enforce authorization with correct resource descriptor', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      await useCase.handle(ctx, { id: eventId });

      expect(authorizationService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'read',
        {
          kind: 'event-log',
          id: eventId.attributes.value,
          uri: `tenant/${tenant1Id.attributes.value}/event/${eventId.attributes.value}`,
          tenant: tenant1Id,
          service: SERVICE_NAME,
        },
        'fine',
      );
    });

    it('should use fine-grained authorization for specific event access', async () => {
      const eventId = new UUID();
      const mockEvent = createMockEventLog({ id: eventId });

      eventLogRepository.findById.mockResolvedValue(mockEvent);
      piiHandler.applyPIIHandling.mockReturnValue(mockEvent);

      await useCase.handle(ctx, { id: eventId });

      // Verify fine-grained enforcement (4th parameter)
      expect(authorizationService.enforceOrThrow).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything(),
        'fine',
      );
    });
  });
});
