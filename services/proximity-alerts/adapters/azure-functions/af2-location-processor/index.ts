// Code-first Azure Functions entrypoint (TypeScript)
// - Builds to index.cjs via esbuild (CommonJS) for the Functions host
// - index.js (loader shim) will require this compiled output or run TS under tsx in dev

// Use CommonJS requires at runtime to avoid ESM pitfalls in the Functions host
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app, trigger } = require('@azure/functions');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'proximity-alerts-af2' },
});

let container: any = null;

export async function processLocationEventsHandler(events: any[], context: any) {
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
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { createProximityAlertsContainer } = require('./dist/di.js');
        container = await createProximityAlertsContainer();
        logger.info('Proximity alerts container initialized');
      } catch (error: any) {
        logger.error({ errorMessage: error?.message, stack: error?.stack }, 'Failed to initialize container');
        throw error;
      }
    }

    const { locationProcessorService } = container;

    // Use the LocationProcessorService to process events
    await locationProcessorService.processLocationEvents(
      events.map((e: any) => ({ body: e })),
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
  handler: async (events: any[], context: any) => processLocationEventsHandler(events, context),
});
