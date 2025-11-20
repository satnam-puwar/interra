// Code-first Azure Functions entrypoint (TypeScript)
// - Builds to index.cjs via esbuild (CommonJS) for the Functions host
// - index.js (loader shim) will require this compiled output or run TS under tsx in dev

// Use TypeScript ESM-style imports; esbuild will transpile to CJS for the Functions host
import { app, trigger, type InvocationContext } from '@azure/functions';
import pino from 'pino';
import { createProximityAlertsContainer, disposeContainer, type ProximityAlertsDIContainer } from '@src/di';
import { ConfigurationError } from '@intterra/errors';
import type { IncidentEvent } from '@src/domain/types/events';
import { mapAzureContextToDomain } from '../context-mapper';
import { incidentEventSchema } from '@adapters/events/schemas/incident-event.schema';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { FormatRegistry } from '@sinclair/typebox';
import { validate as validateUuid } from 'uuid';

// Register UUID format validator for TypeBox (required for format: 'uuid' validation)
FormatRegistry.Set('uuid', validateUuid);

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'proximity-alerts-af1-incident-processor' },
});

let container: ProximityAlertsDIContainer | null = null;
let containerInitPromise: Promise<ProximityAlertsDIContainer> | null = null;

/**
 * Process incident events from Service Bus queue.
 * Validates events against schema and prepares them for processing.
 * Business logic integration with the proximity-alerts service will be added later.
 */
export const processIncidentEventsHandler = async (events: unknown[], context: InvocationContext): Promise<void> => {
  try {
    // Map Azure-specific context to domain-agnostic type
    const contextData = mapAzureContextToDomain(context);
    const { partitionId } = contextData;

    logger.info(
      {
        count: Array.isArray(events) ? events.length : 0,
        invocationId: context.invocationId,
        functionName: context.functionName,
        partitionId,
      },
      'Received incident events from Service Bus',
    );

    if (!Array.isArray(events) || events.length === 0) {
      logger.info('No events in batch; nothing to process');
      return;
    }

    // Lazy-initialize DI container once per instance, serialized across concurrent invocations
    if (container == null) {
      try {
        containerInitPromise ??= createProximityAlertsContainer()
          .then((c: ProximityAlertsDIContainer) => {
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
        'Proximity Alerts DI container was not initialized after attempted initialization in AF1 handler',
      );
    }

// Compile schema once at module initialization
const incidentEventSchemaValidator = TypeCompiler.Compile(incidentEventSchema);

/**
 * Process incident events from Service Bus queue.
 * Validates events against schema and prepares them for processing.
 * Business logic integration with the proximity-alerts service will be added later.
 */
export const processIncidentEventsHandler = async (events: unknown[], context: InvocationContext): Promise<void> => {
  try {
    // Map Azure-specific context to domain-agnostic type
    const contextData = mapAzureContextToDomain(context);
    const { partitionId } = contextData;

    logger.info(
      {
        count: Array.isArray(events) ? events.length : 0,
        invocationId: context.invocationId,
        functionName: context.functionName,
        partitionId,
      },
      'Received incident events from Service Bus',
    );

    if (!Array.isArray(events) || events.length === 0) {
      logger.info('No events in batch; nothing to process');
      return;
    }

    // Lazy-initialize DI container once per instance, serialized across concurrent invocations
    if (container == null) {
      try {
        containerInitPromise ??= createProximityAlertsContainer()
          .then((c: ProximityAlertsDIContainer) => {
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
        'Proximity Alerts DI container was not initialized after attempted initialization in AF1 handler',
      );
    }

    // Parse and validate each event with TypeBox; skip invalid entries but log details
    // Service Bus messages may have a 'body' property, so extract it if present
    const validEvents: IncidentEvent[] = [];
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

      if (!incidentEventSchemaValidator.Check(parsed)) {
        invalidCount += 1;
        logger.warn({ validationErrors: Array.from(incidentEventSchemaValidator.Errors(parsed)) }, 'Event failed schema validation');
        continue;
      }

      // After validation, parsed is guaranteed to match IncidentEvent schema
      const event = parsed;
      validEvents.push(event);
    }

    if (validEvents.length === 0) {
      logger.info({ invalidCount, partitionId }, 'No valid events after validation; nothing to process');
      return;
    }

    // Log summary of valid events (business logic integration will be added later)
    logger.info(
      {
        count: validEvents.length,
        invalidCount,
        partitionId,
        invocationId: context.invocationId,
        success: true,
      },
      'Successfully validated incident events batch',
    );
  } catch (error: unknown) {
    logger.error(
      {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        invocationId: context.invocationId,
      },
      'AF1 incident processor handler error',
    );
    throw error;
  }
};

// Define a Service Bus queue trigger using the v4 code-first generic interface
const sbTrigger = trigger.generic({
  type: 'serviceBusTrigger',
  name: 'events',
  direction: 'in',
  queueName: '%SB_INCIDENTS_QUEUE%',
  connection: 'SB_CONN',
});

app.generic('incidentProcessor', {
  trigger: sbTrigger,
  handler: async (eventOrEvents: unknown | unknown[], context: InvocationContext) => {
    const batch = Array.isArray(eventOrEvents) ? eventOrEvents : [eventOrEvents];
    await processIncidentEventsHandler(batch, context);
  },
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
