import { EventHubProducerClient } from '@azure/event-hubs';
import { ExternalServiceError, BadValueError } from '@intterra/errors';
import type { IEventPublisher } from '@domain/interfaces';

// Azure-specific generic publisher for a single Event Hub
export class AzureEventPublisher<T> implements IEventPublisher<T> {
  private readonly producer: EventHubProducerClient;

  constructor(connectionString: string, eventHubName: string) {
    this.producer = new EventHubProducerClient(connectionString, eventHubName);
  }

  async publish(event: T): Promise<void> {
    const batch = await this.producer.createBatch();
    const added = batch.tryAdd({
      body: event,
      contentType: 'application/json',
    });
    if (!added) {
      throw new BadValueError(
        'Failed to add event to batch - event may be too large for the batch',
      );
    }
    await this.producer.sendBatch(batch);
  }

  async healthCheck(): Promise<void> {
    try {
      await this.producer.getEventHubProperties();
    } catch (error) {
      throw new ExternalServiceError('Event Hub connectivity failed', { cause: error });
    }
  }

  async close(): Promise<void> {
    await this.producer.close();
  }
}
