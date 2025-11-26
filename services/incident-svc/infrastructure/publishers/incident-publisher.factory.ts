import { AzureServiceBusIncidentPublisher } from './azure-servicebus-incident-publisher';
import { ConfigurationError } from '@intterra/errors';
import type { IEventLogPublisher } from '@intterra/event-log';
import { ServiceBusClient } from '@azure/service-bus';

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

  try {
    // Create publisher with connection verification
    // The static create method handles connection verification internally
    const publisher = await AzureServiceBusIncidentPublisher.create(client, queueName);
    return publisher;
  } catch (error) {
    // Clean up the client if initialization fails
    try {
      await client.close();
    } catch (closeError) {
      // Ignore close errors during cleanup
      console.warn('Failed to close Service Bus client after initialization error:', closeError);
    }
    // Rethrow the original initialization error
    throw error;
  }
}
