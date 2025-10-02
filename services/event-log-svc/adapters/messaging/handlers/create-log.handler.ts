import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Value } from '@sinclair/typebox/value';
import type { IEventService } from '@domain/interfaces/event-service';
import type { IPIIClassificationService } from '@domain/interfaces/pii-classification-service';
import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import {
  createLogMessageSchema,
  type CreateLogMessage,
} from '../schemas/create-log-message.schema';
import { createTypeBoxValidators } from '../validation/create-typebox-validators';
import type { PIIClassificationRequest } from '@domain/entities/pii-classification.entity';
import type { CreatePIIAccessLogRequest } from '@domain/entities/pii-access-log.entity';

export class CreateLogMessageHandler {
  constructor(
    private readonly eventService: IEventService,
    private readonly piiClassificationService?: IPIIClassificationService,
    private readonly piiAccessLogService?: IPIIAccessLogService,
  ) {
    createTypeBoxValidators();
  }

  async handle(messageBody: unknown, _messageProperties?: unknown): Promise<void> {
    const processingId = new UUID();
    const startTime = Date.now();

    try {
      // Validate message format
      const message = CreateLogMessageHandler.validateMessage(messageBody);

      // Create a system principal for message processing
      const systemPrincipal: Principal = {
        authenticated: true,
        userId: new UUID(),
        tenantId: new UUID(message.tenant_id),
      };

      // Classify PII in event data before storing (if classification service is available)
      let piiClassificationResult;
      if (this.piiClassificationService && message.event_data != null) {
        try {
          const classificationRequest: PIIClassificationRequest = {
            eventData: message.event_data,
            service: message.service,
            eventType: message.event_type,
            tenantId: message.tenant_id,
            correlationId: message.correlation_id ?? '',
          };

          piiClassificationResult = await this.piiClassificationService.classifyEventData(
            classificationRequest,
            message.correlation_id,
          );

          console.log(
            `🔍 PII classification completed for event ${message.event_type}: ${piiClassificationResult.classifications.length} PII fields detected`,
          );
        } catch (piiError) {
          // Log PII classification error but continue with event processing
          console.warn('⚠️ PII classification failed, continuing with event processing:', piiError);
        }
      }

      // Transform message to create request
      const createRequest = {
        userId: message.user_id,
        tenantId: message.tenant_id,
        service: message.service,
        eventType: message.event_type,
        eventData: message.event_data,
        correlationId: message.correlation_id,
        sessionId: message.session_id,
        ipAddress: message.ip_address,
        userAgent: message.user_agent,
        occurredAt: new Date(message.occurred_at),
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

      // Create the event log entry
      const eventLog = await this.eventService.createEventLog(createRequest, systemPrincipal);

      // Log PII access if PII was detected and access logging service is available
      if (
        this.piiAccessLogService &&
        piiClassificationResult &&
        piiClassificationResult.totalPIIFields > 0
      ) {
        try {
          const accessLogRequest: CreatePIIAccessLogRequest = {
            eventId: eventLog.id,
            principalId: systemPrincipal.userId.attributes.value,
            tenantId: message.tenant_id,
            accessType: 'view', // System processing is considered a "view" access
            piiFields: piiClassificationResult.classifications.map(c => c.fieldPath),
            accessReason: 'system_event_processing',
            ipAddress: message.ip_address,
            userAgent: message.user_agent,
            sessionId: message.session_id,
            correlationId: message.correlation_id,
            riskScore:
              CreateLogMessageHandler.calculateProcessingRiskScore(piiClassificationResult),
          };

          const accessContext = {
            principalId: systemPrincipal.userId.attributes.value,
            tenantId: message.tenant_id,
            sessionId: message.session_id ?? '',
            ipAddress: message.ip_address ?? '',
            userAgent: message.user_agent ?? '',
            accessReason: 'system_event_processing' as const,
            correlationId: message.correlation_id ?? '',
          };

          await this.piiAccessLogService.logAccess(accessLogRequest, accessContext);

          console.log(
            `📋 PII access logged for event ${eventLog.id} with ${piiClassificationResult.totalPIIFields} PII fields`,
          );
        } catch (accessLogError) {
          // Log access logging error but don't fail the main processing
          console.warn('⚠️ PII access logging failed:', accessLogError);
        }
      }

      const processingTime = Date.now() - startTime;

      console.log(
        `✅ Event log created: ${eventLog.id} for tenant ${eventLog.tenantId} (${processingTime}ms)`,
      );

      // Log processing metrics
      CreateLogMessageHandler.logProcessingMetrics(
        processingId,
        message,
        eventLog,
        piiClassificationResult,
        processingTime,
      );
    } catch (error) {
      const processingTime = Date.now() - startTime;

      console.error('❌ Failed to process create log message:', error);

      // Log processing failure
      CreateLogMessageHandler.logProcessingFailure(
        processingId,
        messageBody,
        error,
        processingTime,
      );

      throw error; // Re-throw to trigger retry logic
    }
  }

  private static calculateProcessingRiskScore(
    classificationResult: { totalPIIFields: number; highestSensitivityLevel: number } | undefined,
  ): number {
    if (
      classificationResult == null ||
      typeof classificationResult.totalPIIFields !== 'number' ||
      classificationResult.totalPIIFields === 0
    ) {
      return 0;
    }

    // Base risk for system processing is lower than user access
    const baseRisk = 20;

    // Add risk based on sensitivity level
    const sensitivityRisk = (classificationResult.highestSensitivityLevel / 5) * 30;

    // Add risk based on volume of PII
    const volumeRisk = Math.min(classificationResult.totalPIIFields * 5, 20);

    return Math.round(baseRisk + sensitivityRisk + volumeRisk);
  }

  private static logProcessingMetrics(
    processingId: UUID,
    message: CreateLogMessage,
    eventLog: { id: string },
    piiClassificationResult:
      | { totalPIIFields?: number; highestSensitivityLevel?: number }
      | undefined,
    processingTimeMs: number,
  ): void {
    console.log({
      processingId: processingId.attributes.value,
      eventLogId: eventLog.id,
      tenantId: message.tenant_id,
      service: message.service,
      eventType: message.event_type,
      processingTimeMs,
      piiFieldsDetected: piiClassificationResult?.totalPIIFields ?? 0,
      highestSensitivityLevel: piiClassificationResult?.highestSensitivityLevel ?? 0,
      correlationId: message.correlation_id,
      event: 'message_processing_completed',
    });
  }

  private static logProcessingFailure(
    processingId: UUID,
    messageBody: unknown,
    error: unknown,
    processingTimeMs: number,
  ): void {
    console.error({
      processingId: processingId.attributes.value,
      processingTimeMs,
      error: error instanceof Error ? error.message : 'Unknown error',
      errorStack: error instanceof Error ? error.stack : undefined,
      messageBodyType: typeof messageBody,
      event: 'message_processing_failed',
    });
  }

  private static validateMessage(body: unknown): CreateLogMessage {
    if (!Value.Check(createLogMessageSchema, body)) {
      const errors = [...Value.Errors(createLogMessageSchema, body)];
      throw new Error(`Invalid message format: ${errors.map(e => e.message).join(', ')}`);
    }
    return body as CreateLogMessage;
  }
}
