import { EventHubProducerClient } from '@azure/event-hubs';

export class EventHubService {
  private _incidentsProducer: EventHubProducerClient;

  constructor() {
    this._incidentsProducer = new EventHubProducerClient(
      process.env.EH_CONN!,
      process.env.EH_INCIDENTS ?? 'incidents-eh'
    );
  }

  async healthCheck(): Promise<void> {
    // Test connectivity by getting the properties of the Event Hub
    try {
      await this._incidentsProducer.getEventHubProperties();
    } catch (error) {
      throw new Error(`Event Hub connectivity failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async close(): Promise<void> {
    await this._incidentsProducer.close();
  }
}