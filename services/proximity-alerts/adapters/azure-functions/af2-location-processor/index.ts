// Code-first Azure Functions entrypoint (TypeScript)
// - Builds to index.cjs via esbuild (CommonJS) for the Functions host
// - index.js (loader shim) will require this compiled output or run TS under tsx in dev

// Use TypeScript ESM-style imports; esbuild will transpile to CJS for the Functions host
import { app, trigger, type InvocationContext } from '@azure/functions';
import pino from 'pino';

// Direct import of DI container creation function
import { createProximityAlertsContainer, disposeContainer, type ProximityAlertsDIContainer } from '@src/di';
import { ConfigurationError } from '@intterra/errors';
import type { LocationEvent } from '@src/domain/interfaces';
import { mapAzureContextToDomain } from '../context-mapper';
import { locationEventSchema } from '@adapters/events/schemas/location-event.schema';
import { TypeCompiler } from '@sinclair/typebox/compiler';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'proximity-alerts-af2' },
});

let container: ProximityAlertsDIContainer | null = null;
let containerInitPromise: Promise<ProximityAlertsDIContainer> | null = null;

export const processLocationEventsHandler = async (events: unknown[], context: InvocationContext): Promise<void> => {
  try {
    // Map Azure-specific context to domain-agnostic type
    const eventHubContext = mapAzureContextToDomain(context);
    const { partitionId } = eventHubContext;

    logger.info({ count: Array.isArray(events) ? events.length : 0, partitionId }, 'Received location events');

    if (!Array.isArray(events) || events.length === 0) {
      logger.info('No events in batch; nothing to process');
      return;
    }

    // Lazy-initialize DI container once per instance, serialized across concurrent invocations
    if (container == null) {
      try {
        containerInitPromise ??= createProximityAlertsContainer()
          .then(c => {
            container = c;
            containerInitPromise = null;
            return c;
          })
          .catch((err: unknown) => {
            // Clear the promise so subsequent attempts can retry
            containerInitPromise = null;
            throw err;
          });
        await containerInitPromise;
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

    // Parse and validate each event with TypeBox; skip invalid entries but log details
    const C = TypeCompiler.Compile(locationEventSchema);
    const validEvents: LocationEvent[] = [];
    let invalidCount = 0;
    for (const raw of events) {
      let parsed: unknown = raw;
      try {
        parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (error: unknown) {
        invalidCount += 1;
        logger.warn({ error: error instanceof Error ? error.message : String(error) }, 'Invalid JSON event');
        continue;
      }

      if (!C.Check(parsed)) {
        invalidCount += 1;
        logger.warn({ validationErrors: [...C.Errors(parsed)] }, 'Event failed schema validation');
        continue;
      }

      // After validation, parsed is guaranteed to match LocationEvent schema
      const event = parsed as LocationEvent;
      validEvents.push(event);
    }

    if (validEvents.length === 0) {
      logger.info({ invalidCount }, 'No valid events after validation; nothing to process');
      return;
    }

    // Process only valid events
    await locationProcessorService.processEvents(validEvents, {
      sourcePartitionId: partitionId ?? 'unknown',
    });

    logger.info(
      { count: validEvents.length, invalidCount, partitionId, success: true },
      'Successfully processed location events',
    );
  } catch (error: unknown) {
    logger.error({ error }, 'AF2 handler error');
    throw error;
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
  handler: async (events: unknown[], context: InvocationContext) => processLocationEventsHandler(events, context),
});

// Cleanup on process termination (Azure Functions may not always invoke this)
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, disposing container...');
  if (container) {
    try {
      await disposeContainer(container);
    } catch (error: unknown) {
      logger.error({ error }, 'Error during cleanup');
    }
  }
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, disposing container...');
  if (container) {
    try {
      await disposeContainer(container);
    } catch (error: unknown) {
      logger.error({ error }, 'Error during cleanup');
    }
  }
  process.exit(0);
});
