import type { EventLogClientConfig } from './config';
import { MockEventLogPublisher } from './publisher.mock';
import type { IEventLogPublisher } from './publisher.interface';
import { ServiceBusEventLogPublisher } from './publisher.service-bus';
import { ConfigurationError } from '@intterra/errors';

/**
 * Creates an event log publisher instance based on the provided configuration.
 *
 * If `useMock` is enabled in the configuration, a mock event log publisher is returned,
 * unless the environment is production, in which case an error is thrown.
 * Otherwise, a Service Bus event log publisher is created using the provided Service Bus configuration.
 *
 * @param config - The configuration object for the event log client.
 * @returns An instance of `IEventLogPublisher` based on the configuration.
 * @throws {ConfigurationError} If mock publisher is used in production or Service Bus configuration is missing.
 */
export async function createEventLogPublisher(config: EventLogClientConfig): Promise<IEventLogPublisher> {
  if (config.useMock) {
    if (process.env.NODE_ENV === 'production') {
      throw new ConfigurationError('Mock event log publisher cannot be used in production environment');
    }
    return new MockEventLogPublisher();
  }

  // Ensure Service Bus configuration is provided when not using mock
  if (!config.serviceBus) {
    throw new ConfigurationError('Service Bus configuration is required when not using mock publisher');
  }

  // Dynamically import Azure Service Bus SDK
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const { ServiceBusClient } = await import('@azure/service-bus');

  // Create Service Bus client and sender
  const client = new ServiceBusClient(config.serviceBus.connectionString);
  const sender = client.createSender(config.serviceBus.topicName);

  // Create Service Bus publisher with injected dependencies
  return new ServiceBusEventLogPublisher(client, sender, {
    maxRetries: config.retry.maxRetries,
    retryDelayMs: config.retry.retryDelayMs,
    maxRetryDelayMs: config.retry.maxRetryDelayMs,
  });
}
