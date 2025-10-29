// Code-first Azure Functions entrypoint (TypeScript)
// - Builds to index.cjs via esbuild (CommonJS) for the Functions host
// - index.js (loader shim) will require this compiled output or run TS under tsx in dev

// Use TypeScript ESM-style imports; esbuild will transpile to CJS for the Functions host
import { app, trigger, type InvocationContext } from '@azure/functions';
import pino from 'pino';

// Direct import of DI container creation function
import { createProximityAlertsContainer, type ProximityAlertsDIContainer } from '@app/di';
import { ConfigurationError } from '@intterra/errors';
import type { LocationEvent } from '@src/domain/interfaces';
import { mapAzureContextToDomain } from '../context-mapper';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'proximity-alerts-af2' },
});

let container: ProximityAlertsDIContainer | null = null;

export const processLocationEventsHandler = async (
  events: unknown[],
  context: InvocationContext,
): Promise<void> => {
  try {
    // Map Azure-specific context to domain-agnostic type
    const eventHubContext = mapAzureContextToDomain(context);
    const { partitionId } = eventHubContext;

    logger.info(
      { count: Array.isArray(events) ? events.length : 0, partitionId },
      'Received location events',
    );

    if (!Array.isArray(events) || events.length === 0) {
      logger.info('No events in batch; nothing to process');
      return;
    }

    // Lazy-initialize DI container once per instance
    if (container == null) {
      try {
        // Direct call to DI container creation function - no compiled bundle needed
        container = await createProximityAlertsContainer();
        logger.info('Proximity alerts container initialized');
      } catch (error: unknown) {
        const isErr = error instanceof Error;
        logger.error(
          {
            errorMessage: isErr ? error.message : String(error),
            stack: isErr ? error.stack : undefined,
          },
          'Failed to initialize container',
        );
        throw error;
      }
    }

    // Guarded resolution to satisfy strictNullChecks
    const resolvedContainer = container;
    if (resolvedContainer == null) {
      throw new ConfigurationError(
        'Proximity Alerts DI container was not initialized after attempted initialization in AF2 handler',
      );
    }

    const { locationProcessorService } = resolvedContainer;

    // Use the LocationProcessorService to process events
    // NOTE: Events come as strings (from Event Hub), and are converted to UUID objects
    // inside the LocationProcessorService.processLocationEvent() method
    await locationProcessorService.processLocationEvents(events as LocationEvent[], {
      sourcePartitionId: partitionId ?? 'unknown',
    });

    logger.info(
      { count: events.length, partitionId, success: true },
      'Successfully processed location events',
    );
  } catch (err) {
    logger.error({ err }, 'AF2 handler error');
    throw err;
  }
};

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
  handler: async (events: unknown[], context: InvocationContext) =>
    processLocationEventsHandler(events, context),
});
