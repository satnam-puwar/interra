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
import { FormatRegistry } from '@sinclair/typebox';
import { validate as validateUuid } from 'uuid';

// Register UUID format validator for TypeBox (required for format: 'uuid' validation)
FormatRegistry.Set('uuid', validateUuid);

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'proximity-alerts-af2' },
});

let container: ProximityAlertsDIContainer | null = null;
let containerInitPromise: Promise<ProximityAlertsDIContainer> | null = null;

export const processLocationEventsHandler = async (events: unknown[], context: InvocationContext): Promise<void> => {
  try {
    // Map Azure-specific context to domain-agnostic type
    const contextData = mapAzureContextToDomain(context);
    const { partitionId } = contextData;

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
    // Service Bus messages may have a 'body' property, so extract it if present
    const C = TypeCompiler.Compile(locationEventSchema);
    const validEvents: LocationEvent[] = [];
    let invalidCount = 0;
    for (const item of events) {
      // Extract body from Service Bus message if present, otherwise use item directly
      const raw = typeof item === 'object' && item != null && 'body' in item ? item.body : item;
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
        logger.warn({ validationErrors: Array.from(C.Errors(parsed)) }, 'Event failed schema validation');
        continue;
      }

      // After validation, parsed is guaranteed to match LocationEvent schema
      const event = parsed;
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

// Define a Service Bus queue trigger using the v4 code-first generic interface so tests don't require app.serviceBusQueue()
const sbTrigger = trigger.generic({
  type: 'serviceBusTrigger',
  name: 'events',
  direction: 'in',
  queueName: '%SB_LOCATIONS_QUEUE%',
  connection: 'SB_CONN',
});

app.generic('locationProcessor', {
  trigger: sbTrigger,
  handler: async (eventOrEvents: unknown | unknown[], context: InvocationContext) => {
    logger.info(
      {
        functionName: 'locationProcessor',
        eventCount: Array.isArray(eventOrEvents) ? eventOrEvents.length : 1,
        invocationId: context.invocationId,
        timestamp: new Date().toISOString(),
      },
      'Function triggered - received Service Bus message(s)',
    );
    const batch = Array.isArray(eventOrEvents) ? eventOrEvents : [eventOrEvents];
    await processLocationEventsHandler(batch, context);
  },
});

// Log function registration on startup with detailed diagnostics
// Validate required environment variables (fail fast if missing)
const envQueueNameRaw = process.env.SB_LOCATIONS_QUEUE;
if (envQueueNameRaw == null || envQueueNameRaw.trim() === '') {
  throw new ConfigurationError('SB_LOCATIONS_QUEUE must be set');
}
const envQueueName = envQueueNameRaw.trim();

const sbConn = process.env.SB_CONN;
const hasConnectionString = typeof sbConn === 'string' && sbConn.length > 0;
const sbConnPreview = hasConnectionString ? `${sbConn.substring(0, 30)}...` : 'NOT SET';

logger.info(
  {
    functionName: 'locationProcessor',
    triggerType: 'serviceBusTrigger',
    queueName: envQueueName, // Use actual resolved value for logging
    connectionName: 'SB_CONN',
    hasConnectionString,
    connectionStringPreview: sbConnPreview,
    allEnvVars: {
      SB_LOCATIONS_QUEUE: envQueueName,
      SB_CONN: hasConnectionString ? 'SET (hidden)' : 'NOT SET',
      SB_NOTIFICATIONS_QUEUE: process.env.SB_NOTIFICATIONS_QUEUE ?? null,
    },
  },
  'Azure Function registered - Service Bus trigger configuration',
);

// Additional diagnostic: Log after a short delay to see if trigger connects
setTimeout(() => {
  logger.info(
    {
      functionName: 'locationProcessor',
      queueName: envQueueName, // Use actual resolved value for logging
      hasConnectionString,
      timeSinceStartup: '5s',
    },
    'Service Bus trigger diagnostic check (5s after startup)',
  );
}, 5000);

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
