import { AzureServiceBusIncidentPublisher } from './azure-servicebus-incident-publisher';
import { ConfigurationError } from '@intterra/errors';
import type { IIncidentPublisher } from '@domain/interfaces/incident-publisher.interface';
import type { ServiceBusSender } from '@azure/service-bus';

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
 * Retry configuration for initialization
 */
const RETRY_DELAYS = [500, 1000]; // Exponential backoff: 500ms, 1000ms

/**
 * Verify connection to Azure Service Bus Queue
 * Tests ability to retrieve queue properties without sending data
 *
 * @param sender - Service Bus sender
 * @param queueName - Name of the queue
 * @param logger - Optional logger
 * @throws {Error} If connection check fails after all retry attempts
 */
async function checkConnection(sender: ServiceBusSender, queueName: string, logger?: Logger): Promise<void> {
  for (let attempt = 0; attempt < RETRY_DELAYS.length + 1; attempt++) {
    try {
      // Try to create a batch to verify connection
      const batch = await sender.createMessageBatch();
      batch.tryAddMessage({ body: { test: true } }); // Just to test, won't be sent

      logger?.info(
        {
          queueName,
          attempt: attempt + 1,
        },
        'Service Bus queue connection verified',
      );

      return;
    } catch (error) {
      const isLastAttempt = attempt === RETRY_DELAYS.length;
      const err = error as Error & { retryable?: boolean; code?: string };
      const retryable = err?.retryable !== false;

      logger?.error(
        {
          queueName,
          attempt: attempt + 1,
          maxAttempts: RETRY_DELAYS.length + 1,
          retryable,
          code: err?.code,
          message: err?.message,
        },
        !retryable || isLastAttempt
          ? 'Service Bus connection check failed (giving up)'
          : 'Service Bus connection check failed, retrying...',
      );

      if (!retryable || isLastAttempt) {
        throw new Error(
          `Failed to connect to Service Bus queue '${queueName}' after ${attempt + 1} attempts: ${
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
 * Create and initialize incident publisher with connection verification
 * This encapsulates startup logic to keep DI container clean
 *
 * @param logger - Optional logger for startup messages
 * @returns Initialized incident publisher or null if disabled
 * @throws {ConfigurationError} If SB_CONN environment variable is not set
 * @throws {Error} If connection verification fails
 */
export async function createIncidentPublisher(logger?: Logger): Promise<IIncidentPublisher | null> {
  // Check if publishing is enabled
  const publishingEnabled = process.env.ENABLE_INCIDENT_PUBLISHING !== 'false'; // Enabled by default

  if (!publishingEnabled) {
    logger?.warn({ message: 'Incident publishing is DISABLED (ENABLE_INCIDENT_PUBLISHING=false)' });
    return null;
  }

  const connectionString = process.env.SB_CONN;
  if (connectionString == null || connectionString.trim() === '') {
    throw new ConfigurationError('SB_CONN environment variable must be set for incident publishing');
  }

  const queueName = process.env.SB_INCIDENTS_QUEUE ?? 'incident-processor';

  logger?.info({ queueName }, 'Initializing incident publisher...');

  const publisher = new AzureServiceBusIncidentPublisher(connectionString, queueName);

  if (logger) {
    publisher.setLogger(logger);
  }

  try {
    // Access the internal sender for initialization check
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sender = (publisher as any)._sender as ServiceBusSender;

    // Verify connection (fail fast on startup)
    logger?.info({ queueName }, 'Verifying Service Bus queue connection...');
    await checkConnection(sender, queueName, logger);
    logger?.info({ queueName }, 'Service Bus queue connection verified');

    logger?.info({ queueName }, 'Incident publisher ready');

    return publisher;
  } catch (error) {
    // Clean up the publisher if initialization fails
    logger?.error({ queueName }, 'Incident publisher initialization failed, closing publisher');
    try {
      await publisher.close();
    } catch (closeError) {
      logger?.warn({ queueName, closeError }, 'Failed to close publisher during cleanup');
    }
    // Rethrow the original initialization error
    throw error;
  }
}
