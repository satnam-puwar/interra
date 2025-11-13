import type { ServiceBusClient, ServiceBusSender } from '@azure/service-bus';
import { BadValueError } from '@intterra/errors';
import type { IEventPublisher } from '@domain/interfaces';

/**
 * Azure Service Bus implementation of IEventPublisher.
 * Publishes events to an Azure Service Bus queue.
 */
export class ServiceBusEventPublisher<T> implements IEventPublisher<T> {
  constructor(
    private readonly client: ServiceBusClient,
    private readonly sender: ServiceBusSender,
  ) {}

  async publish(event: T): Promise<void> {
    try {
      await this.sender.sendMessages({
        body: event,
        contentType: 'application/json',
      });
    } catch (error) {
      throw new BadValueError('Failed to publish event to Service Bus', { cause: error });
    }
  }

  async healthCheck(): Promise<void> {
    // Service Bus doesn't have a direct health check API, so we'll just verify the sender is available
    // The actual connection will be tested on the first publish
    if (this.sender == null) {
      throw new Error('Service Bus sender is not initialized');
    }
    // Return successfully - actual connectivity will be tested on first publish
    return Promise.resolve();
  }

  async close(): Promise<void> {
    await this.sender.close();
    await this.client.close();
  }
}
