import { AzureEventHubLocationPublisher } from './azure-eventhub-location-publisher';
import { NoOpEventPublisher } from './event-publisher.noop';
import { ConfigurationError } from '@intterra/errors';
import type { IEventPublisher, LocationEvent } from '@domain/interfaces';
import type { EventHubProducerClient } from '@azure/event-hubs';

/**
 * Logger interface matching Fastify/Pino
 */
export interface Logger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  warn: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * Sleep utility for retry delays
 */
const sleep = async (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Retry configuration for initialization
 */
const RETRY_DELAYS = [500, 1000]; // Exponential backoff: 500ms, 1000ms

/**
 * Verify connection to Azure Event Hub
 * Tests ability to retrieve Event Hub properties without publishing data
 *
 * @param producer - Event Hub producer client
 * @param eventHubName - Name of the Event Hub
 * @param logger - Optional logger
 * @throws {Error} If connection check fails after all retry attempts
 */

async function checkConnection(producer: EventHubProducerClient, eventHubName: string, logger?: Logger): Promise<void> {
  for (let attempt = 0; attempt < RETRY_DELAYS.length + 1; attempt++) {
    try {
      const properties = await producer.getEventHubProperties();

      logger?.info(
        {
          eventHubName,
          partitionIds: properties.partitionIds,
          createdOn: properties.createdOn,
        },
        'Event Hub connection verified',
      );

      return;
    } catch (error) {
      const isLastAttempt = attempt === RETRY_DELAYS.length;
      const err = error as Error & { retryable?: boolean; code?: string };
      const retryable = err?.retryable !== false;

      logger?.error(
        {
          eventHubName,
          attempt: attempt + 1,
          maxAttempts: RETRY_DELAYS.length + 1,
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
          `Failed to connect to Event Hub '${eventHubName}' after ${attempt + 1} attempts: ${
            err?.message ?? 'Unknown error'
          }`,
        );
      }

      const delayMs = RETRY_DELAYS[attempt];
      logger?.info({ attempt: attempt + 1, delayMs }, 'Waiting before retry');
      await sleep(delayMs);
    }
  }
}

/**
 * Warm up Event Hub connection by creating a batch
 * This establishes the connection pool and AMQP links before the first real request
 *
 * @param producer - Event Hub producer client
 * @param eventHubName - Name of the Event Hub
 * @param logger - Optional logger
 * @throws {Error} If warmup fails after all retry attempts
 */
async function warmupConnection(
  producer: EventHubProducerClient,
  eventHubName: string,
  logger?: Logger,
): Promise<void> {
  logger?.info({ eventHubName }, 'Warming up Event Hub connection');

  const warmupTimeout = 10000; // 10 seconds

  // Create warmup promise and attach handler for late rejections
  const warmupPromise = performWarmup(producer, eventHubName, logger);

  // Track if timeout occurred
  let timedOut = false;

  // Add late rejection handler that only logs if timeout already occurred
  warmupPromise.catch((err: unknown) => {
    if (timedOut) {
      // If timeout occurred, warmup may still complete late - log but don't crash
      logger?.warn(
        { eventHubName, error: (err as Error).message },
        'Warmup completed with error after timeout - service already started',
      );
    }
    // If !timedOut, the error will be handled by the try/catch below
  });

  let timeoutHandle: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('Event Hub warmup timed out')), warmupTimeout);
  });

  try {
    await Promise.race([warmupPromise, timeoutPromise]);
  } catch (error) {
    const err = error as Error;
    if (err.message === 'Event Hub warmup timed out') {
      timedOut = true;
      logger?.warn(
        {
          eventHubName,
          timeoutMs: warmupTimeout,
        },
        'Event Hub warmup timed out - service will start with cold connection',
      );
      return;
    }
    throw error;
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
  }
}

/**
 * Internal method to perform the actual warmup with retry logic
 */
async function performWarmup(producer: EventHubProducerClient, eventHubName: string, logger?: Logger): Promise<void> {
  for (let attempt = 0; attempt < RETRY_DELAYS.length + 1; attempt++) {
    try {
      await producer.createBatch();

      logger?.info(
        {
          eventHubName,
          attempt: attempt + 1,
        },
        'Event Hub connection warmed up successfully',
      );

      return;
    } catch (error) {
      const isLastAttempt = attempt === RETRY_DELAYS.length;
      const err = error as Error & { retryable?: boolean; code?: string };
      const retryable = err?.retryable !== false;

      logger?.error(
        {
          eventHubName,
          attempt: attempt + 1,
          maxAttempts: RETRY_DELAYS.length + 1,
          retryable,
          code: err?.code,
          message: err?.message,
        },
        !retryable || isLastAttempt ? 'Event Hub warmup failed (giving up)' : 'Event Hub warmup failed, retrying...',
      );

      if (!retryable || isLastAttempt) {
        throw new Error(
          `Failed to warm up Event Hub connection after ${attempt + 1} attempts: ${err?.message ?? 'Unknown error'}`,
        );
      }

      const delayMs = RETRY_DELAYS[attempt];
      logger?.info({ attempt: attempt + 1, delayMs }, 'Waiting before retry');
      await sleep(delayMs);
    }
  }
}

/**
 * Create and initialize Event Hub publisher with connection verification
 * This encapsulates startup logic to keep DI container clean
 *
 * @param logger - Optional logger for startup messages
 * @returns Initialized and warmed-up Event Hub publisher (or NoOp if mock enabled)
 * @throws {ConfigurationError} If EH_CONN environment variable is not set when Event Hub is enabled, or if EH_USE_MOCK is true in production
 * @throws {Error} If connection verification or warmup fails
 */
export async function createEventHubPublisher(logger?: Logger): Promise<IEventPublisher<LocationEvent>> {
  // Check if mock Event Hub is enabled (useful for local development)
  const useMock = (process.env.EH_USE_MOCK ?? 'false').toLowerCase() === 'true';

  // Prevent mock publisher from being used in production
  if (useMock && process.env.NODE_ENV === 'production') {
    throw new ConfigurationError('EH_USE_MOCK cannot be true in production environment');
  }

  if (useMock) {
    logger?.warn({}, '[Event Hub] Using MOCK Event Hub publisher (EH_USE_MOCK=true)');

    const noOpPublisher = new NoOpEventPublisher();
    if (logger) {
      noOpPublisher.setLogger(logger);
    }

    return noOpPublisher;
  }

  // Event Hub is enabled - proceed with real Azure Event Hub connection
  const eventHubConnectionString = process.env.EH_CONN;
  if (eventHubConnectionString == null) {
    throw new ConfigurationError('EH_CONN must be set when EH_USE_MOCK is not true');
  }

  const eventHubName = process.env.EH_LOCATIONS ?? 'locations-eh';

  logger?.info({ eventHubName }, 'Initializing Event Hub publisher...');

  const publisher = new AzureEventHubLocationPublisher(eventHubConnectionString, eventHubName);

  if (logger) {
    publisher.setLogger(logger);
  }

  try {
    // Access the internal producer for initialization
    const producer = publisher.getProducer();

    // Verify connection and warm up (fail fast on startup)
    logger?.info({ eventHubName }, 'Verifying Event Hub connection...');
    await checkConnection(producer, eventHubName, logger);
    logger?.info({ eventHubName }, 'Event Hub connection verified');

    logger?.info({ eventHubName }, 'Warming up Event Hub connection...');
    await warmupConnection(producer, eventHubName, logger);
    logger?.info({ eventHubName }, 'Event Hub connection ready');

    return publisher;
  } catch (error) {
    // Clean up the publisher if initialization fails
    logger?.error({ eventHubName }, 'Event Hub initialization failed, closing publisher');
    try {
      await publisher.close();
    } catch (closeError) {
      logger?.warn({ eventHubName, closeError }, 'Failed to close publisher during cleanup');
    }
    // Rethrow the original initialization error
    throw error;
  }
}
