import { AzureServiceBusIncidentPublisher } from './azure-servicebus-incident-publisher';
import { ConfigurationError } from '@intterra/errors';
import type { IEventLogPublisher } from '@intterra/event-log';
import { ServiceBusClient, type ServiceBusSender } from '@azure/service-bus';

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
 * @throws {Error} If connection check fails after all retry attempts
 */
async function checkConnection(sender: ServiceBusSender, queueName: string): Promise<void> {
  for (let attempt = 0; attempt < RETRY_DELAYS.length + 1; attempt++) {
    try {
      // Try to create a batch to verify connection
      const batch = await sender.createMessageBatch();
      batch.tryAddMessage({ body: { test: true } }); // Just to test, won't be sent

      return;
    } catch (error) {
      const isLastAttempt = attempt === RETRY_DELAYS.length;
      const err = error as Error & { retryable?: boolean; code?: string };
      const retryable = err?.retryable !== false;

      if (!retryable || isLastAttempt) {
        throw new Error(
          `Failed to connect to Service Bus queue '${queueName}' after ${attempt + 1} attempts: ${
            err?.message ?? 'Unknown error'
          }`,
        );
      }

      const delayMs = RETRY_DELAYS[attempt];
      await sleep(delayMs);
    }
  }
}

/**
 * Create and initialize incident publisher with connection verification
 * This encapsulates startup logic to keep DI container clean
 *
 * @returns Initialized incident publisher or null if disabled
 * @throws {ConfigurationError} If SB_CONN environment variable is not set
 * @throws {Error} If connection verification fails
 */
export async function createIncidentPublisher(): Promise<IEventLogPublisher | null> {
  // Check if publishing is enabled
  const publishingEnabled = process.env.ENABLE_INCIDENT_PUBLISHING !== 'false'; // Enabled by default

  if (!publishingEnabled) {
    return null;
  }

  const connectionString = process.env.SB_CONN;
  if (connectionString == null || connectionString.trim() === '') {
    throw new ConfigurationError('SB_CONN environment variable must be set for incident publishing');
  }

  const queueName = process.env.SB_INCIDENTS_QUEUE ?? 'incident-processor';

  // Create Service Bus client
  const client = new ServiceBusClient(connectionString, {
    retryOptions: {
      maxRetries: 0, // We handle retries ourselves
      timeoutInMs: 5000, // 5 second timeout per attempt
    },
  });

  // Create publisher with the client
  const publisher = new AzureServiceBusIncidentPublisher(client, queueName);

  try {
    // Access the internal sender for initialization check
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sender = (publisher as any)._sender as ServiceBusSender;

    // Verify connection (fail fast on startup)
    await checkConnection(sender, queueName);

    return publisher;
  } catch (error) {
    // Clean up the publisher if initialization fails
    try {
      await publisher.close();
    } catch (closeError) {
      // Ignore close errors during cleanup
      console.warn('Failed to close publisher after initialization error:', closeError);
    }
    // Rethrow the original initialization error
    throw error;
  }
}
