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
  warn: (obj: Record<string, unknown>, msg?: string) => void;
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
   * - Uses the client retryOptions.timeoutInMs (5s) per attempt (maxRetries: 0)
   * - With backoff [500ms, 1000ms], worst-case total ≈16.5s
   * - Matches the request-path publisher latency budget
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
   * Warm up Event Hub connection by creating a batch
   * This establishes the connection pool and AMQP links before the first real request
   *
   * The Azure Event Hubs SDK uses lazy initialization - the actual TCP connection
   * and AMQP link establishment happens on the first createBatch() call, not during
   * client construction or getEventHubProperties(). This can add 5-10 seconds of
   * latency to the first request.
   *
   * By creating a batch during startup, we:
   * 1. Establish TCP connection to Event Hub
   * 2. Negotiate AMQP protocol handshake
   * 3. Create sender links for partitions
   * 4. Validate credentials with actual connection (not just metadata access)
   *
   * This ensures first production request has ~300-400ms latency instead of 8+ seconds.
   *
   * Note: We only create a batch, we don't send any events, so no data is published.
   *
   * Timeout protection: If warmup takes longer than 10 seconds, it will be aborted
   * to prevent blocking service startup indefinitely. The service will continue with
   * cold start behavior (first request will have higher latency).
   *
   * @throws {Error} If warmup fails after all retry attempts or times out
   */
  async warmup(): Promise<void> {
    this._logger?.info({ eventHubName: this._eventHubName }, 'Warming up Event Hub connection');

    // Wrap the warmup logic in a timeout to prevent indefinite hangs during startup
    const warmupTimeout = 10000; // 10 seconds
    const warmupPromise = this.performWarmup();
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Event Hub warmup timed out')), warmupTimeout),
    );

    try {
      await Promise.race([warmupPromise, timeoutPromise]);
    } catch (error) {
      const err = error as Error;
      if (err.message === 'Event Hub warmup timed out') {
        this._logger?.warn(
          {
            eventHubName: this._eventHubName,
            timeoutMs: warmupTimeout,
          },
          'Event Hub warmup timed out - service will start with cold connection',
        );
        // Don't throw - warmup is an optimization, not required for functionality
        // Service will work but first request will experience cold start latency
        return;
      }
      // Re-throw other errors (connection failures, auth issues, etc.)
      throw error;
    }
  }

  /**
   * Internal method to perform the actual warmup with retry logic
   */
  private async performWarmup(): Promise<void> {
    // Use same retry logic as production publishing
    for (let attempt = 0; attempt < this._retryDelays.length + 1; attempt++) {
      try {
        // Creating a batch establishes the AMQP connection without sending any data
        // This is sufficient to warm up the connection for subsequent publishes
        await this._producer.createBatch();

        this._logger?.info(
          {
            eventHubName: this._eventHubName,
            attempt: attempt + 1,
          },
          'Event Hub connection warmed up successfully',
        );

        return;
      } catch (error) {
        const isLastAttempt = attempt === this._retryDelays.length;
        const err = error as Error & { retryable?: boolean; code?: string };
        const retryable = err?.retryable !== false;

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
            ? 'Event Hub warmup failed (giving up)'
            : 'Event Hub warmup failed, retrying...',
        );

        if (!retryable || isLastAttempt) {
          throw new Error(
            `Failed to warm up Event Hub connection after ${attempt + 1} attempts: ${
              err?.message ?? 'Unknown error'
            }`,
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
