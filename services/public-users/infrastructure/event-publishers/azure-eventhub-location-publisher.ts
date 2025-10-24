import { EventHubProducerClient } from '@azure/event-hubs';
import type { ILocationEventPublisher, LocationEvent } from '@domain/interfaces';

/**
 * Sleep utility for retry delays
 */
const sleep = async (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Logger interface matching Fastify/Pino
 */
interface Logger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * Azure Event Hub implementation of location event publisher
 * Publishes location updates to Event Hub for downstream processing by AF2
 */
export class AzureEventHubLocationPublisher implements ILocationEventPublisher {
  private readonly _producer: EventHubProducerClient;
  private readonly _eventHubName: string;
  private readonly _retryDelays: number[] = [500, 1000]; // 500ms, 1s (reduced for request-path publishing)
  private _logger?: Logger;

  constructor(connectionString: string, eventHubName: string = 'locations-eh') {
    if (!connectionString || connectionString.trim() === '') {
      throw new Error('Event Hub connection string is required');
    }

    this._eventHubName = eventHubName;
    this._producer = new EventHubProducerClient(connectionString, eventHubName, {
      retryOptions: {
        maxRetries: 0, // We handle retries ourselves
        timeoutInMs: 5000, // 5 second timeout per attempt (reduced from 10s for request-path)
      },
    });
  }

  /**
   * Set logger instance (Fastify logger with pino)
   * This allows structured logging with request context
   */
  setLogger(logger: Logger): void {
    this._logger = logger;
  }

  /**
   * Publish a location update event to Azure Event Hub
   * Implements retry logic with exponential backoff
   *
   * @param event - Location event matching AF2 schema
   * @throws {Error} If publishing fails after all retry attempts
   */
  async publishLocationUpdate(event: LocationEvent): Promise<void> {
    const timestampSource = AzureEventHubLocationPublisher.determineTimestampSource(event);

    // Enhance metadata with timestamp source for AF2 debugging
    const enrichedEvent: LocationEvent = {
      ...event,
      metadata: {
        ...event.metadata,
        timestampSource,
      },
    };

    // Attempt publish with retry logic
    for (let attempt = 0; attempt < this._retryDelays.length + 1; attempt++) {
      try {
        await this.sendEvent(enrichedEvent);

        // Success - log minimal info (avoid full PII)
        this._logger?.info(
          {
            eventHubName: this._eventHubName,
            userIdPrefix: event.userId?.slice?.(0, 8),
            timestampSource,
          },
          'Location event published',
        );

        return;
      } catch (error) {
        const isLastAttempt = attempt === this._retryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false; // default to retry if unknown

        this._logger?.error(
          {
            // userId intentionally omitted to reduce PII in error logs
            attempt: attempt + 1,
            maxAttempts: this._retryDelays.length + 1,
            retryable,
            code: err?.code,
            message: err?.message ?? 'Unknown error',
            eventHubName: this._eventHubName,
          },
          !retryable || isLastAttempt
            ? 'Failed to publish location event (giving up)'
            : 'Failed to publish location event, retrying...',
        );

        if (!retryable || isLastAttempt) {
          throw new Error(
            `Failed to publish location update to Event Hub: ${err?.message ?? 'Unknown error'}`,
          );
        }

        // Wait before retry with exponential backoff
        const delayMs = this._retryDelays[attempt];
        this._logger?.info({ attempt: attempt + 1, delayMs }, 'Waiting before retry');
        await sleep(delayMs);
      }
    }
  }

  /**
   * Send event to Event Hub with partition key for ordering
   */
  private async sendEvent(event: LocationEvent): Promise<void> {
    const batch = await this._producer.createBatch({
      partitionKey: event.userId, // Ensures all events for same user go to same partition
    });

    const added = batch.tryAdd({
      body: event,
      contentType: 'application/json',
    });

    if (!added) {
      throw new Error('Failed to add location event to batch - event may be too large');
    }

    if (batch.count === 0) {
      throw new Error('Cannot send empty batch - no events were added');
    }

    await this._producer.sendBatch(batch);
  }

  /**
   * Determine whether timestamp is client-provided or server-generated
   * This is informational for AF2 debugging and monitoring
   */
  private static determineTimestampSource(event: LocationEvent): 'client' | 'server' {
    // If metadata already has timestampSource, use it
    const existingSource = event.metadata?.timestampSource;
    if (existingSource !== undefined && existingSource !== null) {
      return existingSource as 'client' | 'server';
    }

    // Otherwise, infer from whether timestamp looks recent (server-generated)
    // or if it's explicitly set (client-provided)
    // This is a heuristic - ideally the caller should set this explicitly
    return 'client'; // Default assumption
  }

  /**
   * Gracefully close the Event Hub connection
   * Should be called during application shutdown
   */
  async close(): Promise<void> {
    this._logger?.info({ eventHubName: this._eventHubName }, 'Closing Event Hub producer client');
    await this._producer.close();
  }
}
