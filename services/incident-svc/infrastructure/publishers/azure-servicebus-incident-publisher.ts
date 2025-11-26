import type { ServiceBusClient, ServiceBusSender } from '@azure/service-bus';
import type { IEventLogPublisher, Event, PublishResult } from '@intterra/event-log';
import { ConfigurationError } from '@intterra/errors';

/**
 * Sleep utility for retry delays
 */
const sleep = async (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Azure Service Bus implementation for publishing public incidents
 * Publishes to a specific queue (not topic) for consumption by AF1 incident processor
 */
export class AzureServiceBusIncidentPublisher implements IEventLogPublisher {
  private readonly _client: ServiceBusClient;
  private readonly _sender: ServiceBusSender;
  private readonly _retryDelays: number[] = [500, 1000, 2000]; // Exponential backoff

  constructor(client: ServiceBusClient, queueName: string = 'incident-processor') {
    if (!queueName || queueName.trim() === '') {
      throw new ConfigurationError('Service Bus queue name is required');
    }

    this._client = client;
    // Create sender for the queue
    this._sender = this._client.createSender(queueName);
  }

  /**
   * Publish an event to Azure Service Bus Queue
   * Implements retry logic with exponential backoff
   *
   * @param event - Event to publish
   * @returns PublishResult indicating success or failure
   */
  async publish<T extends Record<string, unknown>>(event: Event<T>): Promise<PublishResult> {
    // Attempt publish with retry logic
    for (let attempt = 0; attempt < this._retryDelays.length + 1; attempt++) {
      try {
        // Send to Service Bus Queue
        await this._sender.sendMessages({
          body: event,
          contentType: 'application/json',
          messageId: `${event.tenantId}-${event.eventType}-${Date.now()}`, // Unique message ID for idempotency
        });

        return {
          success: true,
          event,
        };
      } catch (error) {
        const isLastAttempt = attempt === this._retryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false; // default to retry if unknown

        if (!retryable || isLastAttempt) {
          return {
            success: false,
            error: `Failed to publish event to Service Bus: ${err?.message ?? 'Unknown error'}`,
            event,
          };
        }

        // Wait before retry with exponential backoff
        const delayMs = this._retryDelays[attempt];
        await sleep(delayMs);
      }
    }

    // This should never be reached, but TypeScript needs it
    return {
      success: false,
      error: 'Failed to publish event to Service Bus: unexpected error',
      event,
    };
  }

  /**
   * Publish multiple events in batch
   * For now, this is implemented as sequential publishes
   */
  async publishBatch<T extends Record<string, unknown>>(events: ReadonlyArray<Event<T>>): Promise<PublishResult[]> {
    const results: PublishResult[] = [];
    for (const event of events) {
      const result = await this.publish(event);
      results.push(result);
    }
    return results;
  }

  /**
   * Gracefully close the Service Bus connection
   * Should be called during application shutdown
   */
  async close(): Promise<void> {
    await this._sender.close();
    await this._client.close();
  }
}
