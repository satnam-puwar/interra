import { Value } from '@sinclair/typebox/value';
import type { IEventService } from '../../../domain/interfaces/event-service';
import type { Principal } from '@intterra/authz';
import { CreateLogMessageSchema, type CreateLogMessage } from '../schemas/create-log-message.schema';

export class CreateLogMessageHandler {
  constructor(private eventService: IEventService) {}

  async handle(messageBody: unknown, messageProperties?: any): Promise<void> {
    try {
      // Validate message format
      const message = this.validateMessage(messageBody);

      // Create a system principal for message processing
      // In a real implementation, this would be based on the service identity
      const systemPrincipal: Principal = {
        authenticated: true,
        userId: 'system',
        tenantId: message.tenant_id,
      };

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
      };

      // Create the event log entry
      const eventLog = await this.eventService.createEventLog(createRequest, systemPrincipal);

      console.log(`✅ Event log created: ${eventLog.id} for tenant ${eventLog.tenantId}`);
    } catch (error) {
      console.error('❌ Failed to process create log message:', error);
      throw error; // Re-throw to trigger retry logic
    }
  }

  private validateMessage(body: unknown): CreateLogMessage {
    if (!Value.Check(CreateLogMessageSchema, body)) {
      const errors = [...Value.Errors(CreateLogMessageSchema, body)];
      throw new Error(`Invalid message format: ${errors.map(e => e.message).join(', ')}`);
    }
    return body as CreateLogMessage;
  }
}