// Root entrypoint for Azure Functions v4 worker (code-first model)
// Register the Event Hub trigger here.

const { app, trigger } = require('@azure/functions');
const pino = require('pino');

const logger = pino({
	level: process.env.LOG_LEVEL || 'info',
	base: { service: 'proximity-alerts-af2' },
});

let container = null;

/**
 * Shared handler for processing Event Hub batches.
 * Exported for tests and used by the code-first function registration.
 * @param {any[]} events
 * @param {import('@azure/functions').InvocationContext} context
 */
async function processLocationEventsHandler(events, context) {
	try {
		const partitionId =
			(context && (context.partitionId || context?.bindingData?.partitionContext?.partitionId)) ||
			undefined;

		logger.info(
			{ count: Array.isArray(events) ? events.length : 0, partitionId },
			'Received location events',
		);

		if (!Array.isArray(events) || events.length === 0) {
			logger.info('No events in batch; nothing to process');
			return;
		}

		// Lazy-initialize DI container once per instance
		if (!container) {
			try {
				// Load compiled DI bundle (esbuild output) - path relative to function app root
				const { createProximityAlertsContainer } = require('./dist/di.js');
				container = await createProximityAlertsContainer();
				logger.info('Proximity alerts container initialized');
			} catch (error) {
				logger.error({ errorMessage: error?.message, stack: error?.stack }, 'Failed to initialize container');
				throw error;
			}
		}

		const { locationProcessorService } = container;

		// Use the LocationProcessorService to process events
		await locationProcessorService.processLocationEvents(
			events.map(e => ({ body: e })),
			{ partitionId: partitionId ?? 'unknown' },
		);

		logger.info({ count: events.length, partitionId, success: true }, 'Successfully processed location events');
	} catch (err) {
		logger.error({ err }, 'AF2 handler error');
		throw err;
	}
}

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

module.exports = { processLocationEventsHandler };
