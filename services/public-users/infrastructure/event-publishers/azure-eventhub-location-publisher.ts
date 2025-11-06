import { EventHubProducerClient } from '@azure/event-hubs';
import type { IEventPublisher, LocationEvent } from '@domain/interfaces';

/**
 * Sleep utility for retry delays
 */
const sleep = async (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Logger interface matching Fastify/Pino
 */
interface Logger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  warn: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * Azure Event Hub implementation of location event publisher
 * Publishes location updates to Event Hub for downstream processing by AF2
 */
export class AzureEventHubLocationPublisher implements IEventPublisher<LocationEvent> {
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

    if (!eventHubName || eventHubName.trim() === '') {
      throw new Error('Event Hub name is required');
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
   * Get the underlying Event Hub producer client
   * Used by factory for initialization (checkConnection, warmup)
   * @internal
   */
  getProducer(): EventHubProducerClient {
    return this._producer;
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
  async publish(event: LocationEvent): Promise<void> {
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
        // Use direct sendBatch for single events - more efficient than createBatch + tryAdd
        // This reduces latency by ~50-100ms compared to the batch creation flow
        await this._producer.sendBatch(
          [
            {
              body: enrichedEvent,
              contentType: 'application/json',
            },
          ],
          {
            partitionKey: event.userId, // Ensures all events for same user go to same partition
          },
        );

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
          throw new Error(`Failed to publish location update to Event Hub: ${err?.message ?? 'Unknown error'}`);
        }

        // Wait before retry with exponential backoff
        const delayMs = this._retryDelays[attempt];
        this._logger?.info({ attempt: attempt + 1, delayMs }, 'Waiting before retry');
        await sleep(delayMs);
      }
    }
  }

  /**
   * Determine whether timestamp is client-provided or server-generated
   * This is informational for AF2 debugging and monitoring
   */
  private static determineTimestampSource(event: LocationEvent): 'client' | 'server' {
    // Trust only 'client' | 'server'; otherwise default to 'client'
    const src = event.metadata?.timestampSource;
    return src === 'client' || src === 'server' ? src : 'client';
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
