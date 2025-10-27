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
  // Retry configuration for request-path publishing:
  // - Exponential backoff: [500ms, 1000ms] between attempts
  // - Total: 3 attempts (initial + 2 retries)
  // - Max latency: ~16.5s (3 × 5s timeout + 1.5s backoff)
  private readonly _retryDelays: number[] = [500, 1000];
  private _logger?: Logger;

  constructor(connectionString: string, eventHubName: string = 'locations-eh') {
    if (!connectionString || connectionString.trim() === '') {
      throw new Error('Event Hub connection string is required');
    }

    this._eventHubName = eventHubName;
    this._producer = new EventHubProducerClient(connectionString, eventHubName, {
      retryOptions: {
        maxRetries: 0, // We handle retries ourselves
        // Timeout configuration for request-path publishing:
        // - 5s timeout per attempt (reduced from default 10s)
        // - Combined with retry logic: 3 attempts × 5s + backoff (500ms + 1s) = ~16.5s max
        // - This blocks HTTP requests but provides immediate error feedback to clients
        // - See location-update.ts route for full trade-off discussion
        timeoutInMs: 5000,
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
   * Verify connection to Azure Event Hub during application startup
   * Tests ability to retrieve Event Hub properties without publishing data
   * Implements retry logic to handle transient network failures during startup
   *
   * Timeout behavior:
   * - Azure SDK default per-operation timeout: ~60 seconds
   * - With 3 attempts and exponential backoff: max ~3 minutes total
   * - Controlled by SDK's TryTimeout/OperationTimeout, not retryOptions.timeoutInMs
   *
   * @throws {Error} If connection check fails after all retry attempts
   */
  async checkConnection(): Promise<void> {
    // Use same retry logic as publishing to handle transient failures
    for (let attempt = 0; attempt < this._retryDelays.length + 1; attempt++) {
      try {
        // Get Event Hub properties as a lightweight connection test
        // This validates credentials and Event Hub existence without sending data
        const properties = await this._producer.getEventHubProperties();

        this._logger?.info(
          {
            eventHubName: this._eventHubName,
            partitionIds: properties.partitionIds,
            createdOn: properties.createdOn,
          },
          'Event Hub connection verified',
        );

        return;
      } catch (error) {
        const isLastAttempt = attempt === this._retryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false; // default to retry if unknown

        this._logger?.error(
          {
            eventHubName: this._eventHubName,
            attempt: attempt + 1,
            maxAttempts: this._retryDelays.length + 1,
            retryable,
            code: err?.code,
            message: err?.message,
          },
          !retryable || isLastAttempt
            ? 'Event Hub connection check failed (giving up)'
            : 'Event Hub connection check failed, retrying...',
        );

        if (!retryable || isLastAttempt) {
          throw new Error(
            `Failed to connect to Event Hub '${this._eventHubName}' after ${
              attempt + 1
            } attempts: ${err?.message ?? 'Unknown error'}`,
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
