import { EventHubProducerClient } from '@azure/event-hubs';
import type { IncidentEvent, LocationEvent } from '../types/events.js';

export class EventHubService {
  private _incidentsProducer: EventHubProducerClient;
  private _locationsProducer: EventHubProducerClient;

  constructor() {
    this._incidentsProducer = new EventHubProducerClient(
      process.env.EH_CONN!,
      process.env.EH_INCIDENTS ?? 'incidents-eh'
    );

    this._locationsProducer = new EventHubProducerClient(
      process.env.EH_CONN!,
      process.env.EH_LOCATIONS ?? 'locations-eh'
    );
  }

  async publishIncident(incident: IncidentEvent): Promise<void> {
    const batch = await this._incidentsProducer.createBatch();
    batch.tryAdd({ 
      body: incident, 
      contentType: 'application/json' 
    });
    await this._incidentsProducer.sendBatch(batch);
  }

  async publishLocation(location: LocationEvent): Promise<void> {
    const batch = await this._locationsProducer.createBatch();
    batch.tryAdd({ 
      body: location, 
      contentType: 'application/json' 
    });
    await this._locationsProducer.sendBatch(batch);
  }

  async healthCheck(): Promise<void> {
    // Test connectivity by getting the properties of the Event Hub
    try {
      await this._incidentsProducer.getEventHubProperties();
      await this._locationsProducer.getEventHubProperties();
    } catch (error) {
      throw new Error(`Event Hub connectivity failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async close(): Promise<void> {
    await this._incidentsProducer.close();
    await this._locationsProducer.close();
  }
}