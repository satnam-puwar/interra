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
  private readonly _initRetryDelays: number[] = [500, 1000]; // Shorter retry for initialization

  /**
   * Constructor for creating a publisher instance
   * For production use, prefer the static `create` method which includes connection verification
   *
   * @param client - Azure Service Bus client
   * @param queueName - Name of the queue to publish to
   * @throws {ConfigurationError} If queue name is invalid
   */
  constructor(client: ServiceBusClient, queueName: string = 'incident-processor') {
    if (!queueName || queueName.trim() === '') {
      throw new ConfigurationError('Service Bus queue name is required');
    }

    this._client = client;
    this._sender = client.createSender(queueName);
  }

  /**
   * Create and initialize a new publisher with connection verification
   * This is the recommended way to create a publisher in production
   *
   * @param client - Azure Service Bus client
   * @param queueName - Name of the queue to publish to
   * @returns Promise that resolves to initialized publisher
   * @throws {ConfigurationError} If queue name is invalid
   * @throws {Error} If connection verification fails
   */
  static async create(
    client: ServiceBusClient,
    queueName: string = 'incident-processor',
  ): Promise<AzureServiceBusIncidentPublisher> {
    const publisher = new AzureServiceBusIncidentPublisher(client, queueName);
    await publisher.verifyConnection(queueName);
    return publisher;
  }

  /**
   * Verify connection to Azure Service Bus Queue
   * Tests ability to create a message batch without sending data
   * @param queueName - Name of the queue (for error messages)
   * @throws {Error} If connection check fails after all retry attempts
   */
  private async verifyConnection(queueName: string): Promise<void> {
    for (let attempt = 0; attempt < this._initRetryDelays.length + 1; attempt++) {
      try {
        // Try to create a batch to verify connection
        const batch = await this._sender.createMessageBatch();
        batch.tryAddMessage({ body: { test: true } }); // Just to test, won't be sent
        return;
      } catch (error) {
        const isLastAttempt = attempt === this._initRetryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false;

        if (!retryable || isLastAttempt) {
          throw new Error(
            `Failed to connect to Service Bus queue '${queueName}' after ${attempt + 1} attempts: ${
              err?.message ?? 'Unknown error'
            }`,
          );
        }

        const delayMs = this._initRetryDelays[attempt];
        await sleep(delayMs);
      }
    }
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
