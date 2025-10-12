import type { InvocationContext } from '@azure/functions';
import { app } from '@azure/functions';
import { validateIncidentEvent } from '../domain/events/validators.js';
import type { IncidentEvent } from '../types/index.js';

app.eventHub('incident-processor', {
  eventHubName: process.env.EH_INCIDENTS ?? 'incidents-eh',
  connection: 'EH_CONN',
  consumerGroup: 'af1-cg',
  cardinality: 'many',
  handler: async (messages: unknown, context: InvocationContext) => {
    const events = Array.isArray(messages) ? messages : [messages];

    context.log(`Processing ${events.length} incident events`);

    for (const event of events) {
      try {
        // Validate event
        const validation = validateIncidentEvent(event);
        if (!validation.isValid) {
          context.warn('Invalid incident event', validation.errors);
          continue;
        }

        const incident = validation.data!;

        // Process incident based on event type
        await processIncidentEvent(incident, context);

        context.log(`Successfully processed incident event: ${incident.eventType} for incident ${incident.incidentId || 'new'}`);
      } catch (error) {
        context.error(`Failed to process incident event`, error);
        // Continue processing other events
      }
    }
  }
});

async function processIncidentEvent(
  incident: IncidentEvent,
  context: InvocationContext
): Promise<void> {
  try {
    switch (incident.eventType) {
      case 'create':
        await createIncident(incident, context);
        break;
      case 'update':
        await updateIncident(incident, context);
        break;
      case 'reindex':
        await reindexIncident(incident, context);
        break;
      default:
        context.warn(`Unknown event type: ${incident.eventType}`);
    }
  } catch (error) {
    context.error('Error processing incident event', error);
    throw error;
  }
}

async function createIncident(
  incident: IncidentEvent,
  context: InvocationContext
): Promise<void> {
  context.log(`createIncident called for incident: ${incident.incidentId || 'new'}`);
  // TODO: Implement incident creation logic
}

async function updateIncident(
  incident: IncidentEvent,
  context: InvocationContext
): Promise<void> {
  context.log(`updateIncident called for incident: ${incident.incidentId}`);
  // TODO: Implement incident update logic
}

async function reindexIncident(
  incident: IncidentEvent,
  context: InvocationContext
): Promise<void> {
  context.log(`reindexIncident called for incident: ${incident.incidentId}`);
  // TODO: Implement incident reindex logic
}