import type { CreatePIIAccessLogRequest } from '@domain/entities/pii-access-log.entity';
import type { PIIClassificationRequest } from '@domain/entities/pii-classification.entity';
import type { IPIIClassifier, IPIIHandler } from '@domain/interfaces';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/src/authorization-service.types';
import { BadValueError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { SERVICE_NAME } from '@src/service-name';
import { createTypeBoxValidators } from '@src/validation/create-typebox-validators';

const createLogMessageSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  service: Type.String({ maxLength: 100 }),
  eventType: Type.String({ maxLength: 200 }),
  eventData: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  correlationId: Type.Optional(Type.String({ format: 'uuid' })),
  sessionId: Type.Optional(Type.String({ maxLength: 255 })),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  occurredAt: Type.String({ format: 'date-time' }),
});

export const key = 'event.create' as const;

export type Request = {
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData?: Record<string, unknown> | undefined;
  correlationId?: string | undefined;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt: string;
};

export type Deps = {
  piiClassifier: IPIIClassifier;
  piiHandler: IPIIHandler;
  eventLogRepository: IEventLogRepository;
  authorizationService: IAuthorizationService;
};

export class CreateEvent implements KeyedUseCase<Ctx, typeof key, Request, void> {
  readonly key = key;
  constructor(private readonly deps: Deps) {
    createTypeBoxValidators();
  }
  handle: Handler<Ctx, Request, void> = async (ctx, request) => {
    const processingId = new UUID();
    const startTime = Date.now();
    const { logger, principal: systemPrincipal } = ctx;
    const { piiClassifier, eventLogRepository, authorizationService, piiHandler } = this.deps;

    logger.info(`🔔 Processing create event log message, processingId=${processingId.attributes.value}`);

    try {
      // Validate message format
      const message = CreateEvent.validateRequest(request);

      // Classify PII in event data before storing (if classification service is available)
      let piiClassificationResult;
      if (message.eventData != null) {
        try {
          const classificationRequest: PIIClassificationRequest = {
            eventData: message.eventData,
            service: message.service,
            eventType: message.eventType,
            tenantId: message.tenantId,
            correlationId: message.correlationId ?? '',
          };
          piiClassificationResult = await piiClassifier.classifyEventData(classificationRequest, message.correlationId);

          logger.info(`🔍 PII classification completed`, {
            eventType: message.eventType,
            totalPIIFields: piiClassificationResult.totalPIIFields,
            highestSensitivityLevel: piiClassificationResult.highestSensitivityLevel,
            complianceFlags: piiClassificationResult.complianceFlags,
            classifiedAt: piiClassificationResult.classifiedAt,
            processingId: processingId.attributes.value,
          });
        } catch (piiError) {
          // Log PII classification error but continue with event processing
          logger.warn('❗PII classification failed', {
            error: piiError instanceof Error ? piiError.message : 'Unknown error',
            processingId: processingId.attributes.value,
          });
        }
      }

      // Transform message to create request
      const createRequest = {
        userId: new UUID(message.userId),
        tenantId: new UUID(message.tenantId),
        service: message.service,
        eventType: message.eventType,
        eventData: message.eventData,
        correlationId: message.correlationId,
        sessionId: message.sessionId,
        ipAddress: message.ipAddress,
        userAgent: message.userAgent,
        occurredAt: new Date(message.occurredAt),
        createdBy: 'service-bus-processor',
        // Include PII classification metadata if available
        ...(piiClassificationResult && {
          piiClassification: {
            totalPIIFields: piiClassificationResult.totalPIIFields,
            highestSensitivityLevel: piiClassificationResult.highestSensitivityLevel,
            complianceFlags: piiClassificationResult.complianceFlags,
            classifiedAt: piiClassificationResult.classifiedAt,
          },
        }),
      };

      // validate permission to perform this action
      await CreateEvent.enforceEventCreate(systemPrincipal, createRequest.tenantId, authorizationService);

      // Create the event log entry
      const eventLog = await eventLogRepository.create(createRequest);

      // Log PII access if PII was detected and access logging service is available
      if (piiClassificationResult && piiClassificationResult.totalPIIFields > 0) {
        try {
          const accessLogRequest: CreatePIIAccessLogRequest = {
            eventLogId: eventLog.id,
            principalId: systemPrincipal.userId,
            tenantId: new UUID(message.tenantId),
            accessType: 'view', // System processing is considered a "view" access
            piiFields: piiClassificationResult.classifications.map(c => c.fieldPath),
            accessReason: 'system_event_processing',
            ipAddress: message.ipAddress,
            userAgent: message.userAgent,
            sessionId: message.sessionId,
            correlationId: message.correlationId,
          };

          await piiHandler.logAccess(accessLogRequest);

          logger.info(`PII access logged for event`, {
            eventLogId: eventLog.id.attributes.value,
            processingId: processingId.attributes.value,
            totalPIIFields: piiClassificationResult.totalPIIFields,
          });
        } catch (accessLogError) {
          // Log access logging error but don't fail the main processing
          logger.warn('PII access logging failed', {
            error: accessLogError instanceof Error ? accessLogError.message : 'Unknown error',
            processingId: processingId.attributes.value,
          });
        }
      }

      const processingTime = Date.now() - startTime;

      logger.info(`Event log created successfully`, {
        eventLogId: eventLog.id.attributes.value,
        tenantId: eventLog.tenantId.attributes.value,
        processingId: processingId.attributes.value,
        processingTimeMs: processingTime,
      });

      // Log processing metrics
      logger.info('Event processing metrics logged', {
        processingId: processingId.attributes.value,
        eventLogId: eventLog.id,
        tenantId: request.tenantId,
        service: request.service,
        eventType: request.eventType,
        processingTimeMs: processingTime,
        piiFieldsDetected: piiClassificationResult?.totalPIIFields ?? 0,
        highestSensitivityLevel: piiClassificationResult?.highestSensitivityLevel ?? 0,
        correlationId: request.correlationId,
        event: 'message_processing_completed',
      });
    } catch (error) {
      const processingTime = Date.now() - startTime;

      logger.error(`Failed to process create event log message`, {
        processingId: processingId.attributes.value,
        processingTimeMs: processingTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Log processing failure
      CreateEvent.logProcessingFailure(processingId, error, processingTime);

      throw error; // Re-throw to trigger retry logic
    }
  };

  private static async enforceEventCreate(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const tenantString = targetTenant.attributes.value;

    const resource: Resource = {
      kind: 'event-log',
      uri: `tenant/${tenantString}/event`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'create', resource, 'fine');
  }

  private static logProcessingFailure(processingId: UUID, error: unknown, processingTimeMs: number): void {
    console.error({
      processingId: processingId.attributes.value,
      processingTimeMs,
      error: error instanceof Error ? error.message : 'Unknown error',
      errorStack: error instanceof Error ? error.stack : undefined,
      event: 'message_processing_failed',
    });
  }

  private static validateRequest(request: Request): Request {
    if (!Value.Check(createLogMessageSchema, request)) {
      const errors = Array.from(Value.Errors(createLogMessageSchema, request));
      throw new BadValueError(`Invalid message format: ${errors.map(e => e.message).join(', ')}`);
    }
    return request;
  }
}

export const makeCreateEvent = (deps: Deps): CreateEvent => new CreateEvent(deps);
