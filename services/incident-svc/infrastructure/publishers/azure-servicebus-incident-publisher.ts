import type { ServiceBusSender } from '@azure/service-bus';
import { ServiceBusClient } from '@azure/service-bus';
import type { IIncidentPublisher, PublicIncidentEvent } from '@domain/interfaces/incident-publisher.interface';

/**
 * Logger interface matching Fastify/Pino
 */
interface Logger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  warn: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * Sleep utility for retry delays
 */
const sleep = async (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Azure Service Bus implementation for publishing public incidents
 * Publishes to a specific queue (not topic) for consumption by AF1 incident processor
 */
export class AzureServiceBusIncidentPublisher implements IIncidentPublisher {
  private readonly _client: ServiceBusClient;
  private readonly _sender: ServiceBusSender;
  private readonly _queueName: string;
  private readonly _retryDelays: number[] = [500, 1000, 2000]; // Exponential backoff
  private _logger?: Logger;

  constructor(connectionString: string, queueName: string = 'incident-processor') {
    if (!connectionString || connectionString.trim() === '') {
      throw new Error('Service Bus connection string is required');
    }

    if (!queueName || queueName.trim() === '') {
      throw new Error('Service Bus queue name is required');
    }

    this._queueName = queueName;
    this._client = new ServiceBusClient(connectionString, {
      retryOptions: {
        maxRetries: 0, // We handle retries ourselves
        timeoutInMs: 5000, // 5 second timeout per attempt
      },
    });

    // Create sender for the queue
    this._sender = this._client.createSender(queueName);
  }

  /**
   * Set logger instance (Fastify logger with pino)
   * This allows structured logging with request context
   */
  setLogger(logger: Logger): void {
    this._logger = logger;
  }

  /**
   * Publish a public incident event to Azure Service Bus Queue
   * Implements retry logic with exponential backoff
   *
   * @param event - Public incident event to publish
   * @throws {Error} If publishing fails after all retry attempts
   */
  async publish(event: PublicIncidentEvent): Promise<void> {
    const incidentId = event.incident.id.attributes.value;

    // Attempt publish with retry logic
    for (let attempt = 0; attempt < this._retryDelays.length + 1; attempt++) {
      try {
        // Send to Service Bus Queue
        await this._sender.sendMessages({
          body: event,
          contentType: 'application/json',
          messageId: incidentId, // Use incident ID as message ID for idempotency
          // Use incident ID as session ID to ensure all updates for same incident are processed in order
          sessionId: incidentId,
        });

        // Success - log minimal info
        this._logger?.info(
          {
            queueName: this._queueName,
            incidentId,
            eventType: event.eventType,
            attempt: attempt + 1,
          },
          'Public incident published to Service Bus',
        );

        return;
      } catch (error) {
        const isLastAttempt = attempt === this._retryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false; // default to retry if unknown

        this._logger?.error(
          {
            queueName: this._queueName,
            incidentId,
            eventType: event.eventType,
            attempt: attempt + 1,
            maxAttempts: this._retryDelays.length + 1,
            retryable,
            code: err?.code,
            message: err?.message ?? 'Unknown error',
          },
          !retryable || isLastAttempt
            ? 'Failed to publish incident to Service Bus (giving up)'
            : 'Failed to publish incident to Service Bus, retrying...',
        );

        if (!retryable || isLastAttempt) {
          throw new Error(`Failed to publish public incident to Service Bus: ${err?.message ?? 'Unknown error'}`);
        }

        // Wait before retry with exponential backoff
        const delayMs = this._retryDelays[attempt];
        this._logger?.info({ attempt: attempt + 1, delayMs }, 'Waiting before retry');
        await sleep(delayMs);
      }
    }
  }

  /**
   * Gracefully close the Service Bus connection
   * Should be called during application shutdown
   */
  async close(): Promise<void> {
    this._logger?.info({ queueName: this._queueName }, 'Closing Service Bus sender');
    await this._sender.close();
    await this._client.close();
  }
}
