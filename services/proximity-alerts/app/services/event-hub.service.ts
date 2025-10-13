import { EventHubProducerClient } from '@azure/event-hubs';

export interface IncidentEvent {
  incidentId?: string;
  tenantId: string;
  name: string;
  description?: string;
  lat: number;
  lon: number;
  radiusMeters: number;
  status?: 'active' | 'inactive' | 'resolved';
  incidentCreationTimestamp?: string;
  endedAt?: string;
  metadata?: Record<string, unknown>;
  eventType?: 'create' | 'update' | 'reindex';
}

export interface LocationEvent {
  userId: string;
  lat: number;
  lon: number;
  proximityKm?: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

export class EventHubService {
  private readonly _incidentsProducer: EventHubProducerClient;
  private readonly _locationsProducer: EventHubProducerClient;

  constructor(
    connectionString: string,
    incidentsEventHubName: string = 'incidents-eh',
    locationsEventHubName: string = 'locations-eh',
  ) {
    this._incidentsProducer = new EventHubProducerClient(connectionString, incidentsEventHubName);

    this._locationsProducer = new EventHubProducerClient(connectionString, locationsEventHubName);
  }

  async publishIncident(incident: IncidentEvent): Promise<void> {
    const batch = await this._incidentsProducer.createBatch();
    const added = batch.tryAdd({
      body: incident,
      contentType: 'application/json',
    });

    if (!added) {
      throw new Error(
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
      throw new Error(
        'Failed to add location event to batch - event may be too large for the batch',
      );
    }

    if (batch.count === 0) {
      throw new Error('Cannot send empty batch - no events were added');
    }

    await this._locationsProducer.sendBatch(batch);
  }

  async healthCheck(): Promise<void> {
    // Test connectivity by getting the properties of the Event Hub
    try {
      await this._incidentsProducer.getEventHubProperties();
      await this._locationsProducer.getEventHubProperties();
    } catch (error) {
      throw new Error(
        `Event Hub connectivity failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  async close(): Promise<void> {
    await this._incidentsProducer.close();
    await this._locationsProducer.close();
  }
}
