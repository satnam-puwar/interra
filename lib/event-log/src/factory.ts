import type { EventLogClientConfig } from './config';
import { MockEventLogPublisher } from './mock-publisher';
import type { IEventLogPublisher } from './publisher.interface';
import { ServiceBusEventLogPublisher } from './service-bus-publisher';

/**
 * Factory function to create an event log publisher based on configuration.
 * Returns a MockEventLogPublisher if event logging is disabled or in test environment.
 * Otherwise returns a ServiceBusEventLogPublisher.
 */
export function createEventLogPublisher(config: EventLogClientConfig): IEventLogPublisher {
  // Use mock publisher if disabled or in test environment
  if (!config.enabled || process.env.NODE_ENV === 'test') {
    return new MockEventLogPublisher();
  }

  // Create Service Bus publisher
  return new ServiceBusEventLogPublisher({
    connectionString: config.serviceBus.connectionString,
    topicName: config.serviceBus.topicName,
    maxRetries: config.retry.maxRetries,
    retryDelayMs: config.retry.retryDelayMs,
    maxRetryDelayMs: config.retry.maxRetryDelayMs,
  });
}
