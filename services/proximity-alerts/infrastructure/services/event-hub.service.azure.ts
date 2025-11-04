import { EventHubProducerClient } from '@azure/event-hubs';
import { ExternalServiceError, BadValueError } from '@intterra/errors';
import type { IEventHubService, IncidentEvent, LocationEvent } from '@domain/interfaces';

// Azure-specific implementation of the Event Hub service
export class AzureEventHubService implements IEventHubService {
  private readonly _incidentsProducer: EventHubProducerClient;
  private readonly _locationsProducer: EventHubProducerClient;

  constructor(
    connectionString: string,
    incidentsEventHubName: string = 'incidents-eh',
    locationsEventHubName: string = 'locations-eh',
  ) {
    this._incidentsProducer = AzureEventHubService.createProducer(
      connectionString,
      incidentsEventHubName,
    );
    this._locationsProducer = AzureEventHubService.createProducer(
      connectionString,
      locationsEventHubName,
    );
  }

  private static createProducer(connectionString: string, hubName: string): EventHubProducerClient {
    return new EventHubProducerClient(connectionString, hubName);
  }

  async publishIncident(incident: IncidentEvent): Promise<void> {
    const batch = await this._incidentsProducer.createBatch();
    const added = batch.tryAdd({
      body: incident,
      contentType: 'application/json',
    });

    if (!added) {
      throw new BadValueError(
        'Failed to add incident event to batch - event may be too large for the batch',
      );
    }

    await this._incidentsProducer.sendBatch(batch);
  }

  async publishLocation(location: LocationEvent): Promise<void> {
    const batch = await this._locationsProducer.createBatch();
    const added = batch.tryAdd({
      body: location,
      contentType: 'application/json',
    });

    if (!added) {
      throw new BadValueError(
        'Failed to add location event to batch - event may be too large for the batch',
      );
    }

    if (batch.count === 0) {
      throw new BadValueError('Cannot send empty batch - no events were added');
    }

    await this._locationsProducer.sendBatch(batch);
  }

  async healthCheck(): Promise<void> {
    // Test connectivity by getting the properties of the Event Hub
    try {
      await this._incidentsProducer.getEventHubProperties();
      await this._locationsProducer.getEventHubProperties();
    } catch (error) {
      throw new ExternalServiceError('Event Hub connectivity failed', { cause: error });
    }
  }

  async close(): Promise<void> {
    await this._incidentsProducer.close();
    await this._locationsProducer.close();
  }
}
