// Root entrypoint for Azure Functions v4 worker (code-first model)
// Register the Event Hub trigger here.

const { app, trigger } = require('@azure/functions');
const { processLocationEventsHandler } = require('./handler');

// Define an Event Hub trigger using the v4 code-first model.
// Env-based config mirrors the previous function.json.
const ehTrigger = trigger.generic({
	type: 'eventHubTrigger',
	name: 'events',
	direction: 'in',
	eventHubName: '%EH_LOCATIONS%',
	connection: 'EH_CONN',
	consumerGroup: '%EH_CONSUMER_GROUP%',
	cardinality: 'many',
});

app.generic('locationProcessor', {
	trigger: ehTrigger,
	handler: async (events, context) => processLocationEventsHandler(events, context),
});
