"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventHubService = void 0;
const event_hubs_1 = require("@azure/event-hubs");
class EventHubService {
    _incidentsProducer;
    _locationsProducer;
    constructor(connectionString, incidentsEventHubName = 'incidents-eh', locationsEventHubName = 'locations-eh') {
        this._incidentsProducer = new event_hubs_1.EventHubProducerClient(connectionString, incidentsEventHubName);
        this._locationsProducer = new event_hubs_1.EventHubProducerClient(connectionString, locationsEventHubName);
    }
    async publishIncident(incident) {
        const batch = await this._incidentsProducer.createBatch();
        const added = batch.tryAdd({
            body: incident,
            contentType: 'application/json',
        });
        if (!added) {
            throw new Error('Failed to add incident event to batch - event may be too large for the batch');
        }
        await this._incidentsProducer.sendBatch(batch);
    }
    async publishLocation(location) {
        const batch = await this._locationsProducer.createBatch();
        const added = batch.tryAdd({
            body: location,
            contentType: 'application/json',
        });
        if (!added) {
            throw new Error('Failed to add location event to batch - event may be too large for the batch');
        }
        if (batch.count === 0) {
            throw new Error('Cannot send empty batch - no events were added');
        }
        await this._locationsProducer.sendBatch(batch);
    }
    async healthCheck() {
        // Test connectivity by getting the properties of the Event Hub
        try {
            await this._incidentsProducer.getEventHubProperties();
            await this._locationsProducer.getEventHubProperties();
        }
        catch (error) {
            throw new Error(`Event Hub connectivity failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    async close() {
        await this._incidentsProducer.close();
        await this._locationsProducer.close();
    }
}
exports.EventHubService = EventHubService;
