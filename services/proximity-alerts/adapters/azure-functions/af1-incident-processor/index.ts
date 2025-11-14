// Code-first Azure Functions entrypoint (TypeScript)
// - Builds to index.cjs via esbuild (CommonJS) for the Functions host
// - index.js (loader shim) will require this compiled output or run TS under tsx in dev

// Use TypeScript ESM-style imports; esbuild will transpile to CJS for the Functions host
import { app, trigger, type InvocationContext } from '@azure/functions';
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'proximity-alerts-af1-incident-processor' },
});

/**
 * Process incident events from Service Bus queue.
 * This is the initial setup that receives events and logs them.
 * Business logic integration with the proximity-alerts service will be added later.
 */
export const processIncidentEventsHandler = async (events: unknown[], context: InvocationContext): Promise<void> => {
  try {
    // Use await to satisfy async requirement - will be used for business logic later
    await Promise.resolve();

    logger.info(
      {
        count: Array.isArray(events) ? events.length : 0,
        invocationId: context.invocationId,
        functionName: context.functionName,
      },
      'Received incident events from Service Bus',
    );

    if (!Array.isArray(events) || events.length === 0) {
      logger.info('No events in batch; nothing to process');
      return;
    }

    // Process each event
    for (let i = 0; i < events.length; i++) {
      const event = events[i];

      // Extract body from Service Bus message if present, otherwise use event directly
      const raw = typeof event === 'object' && event != null && 'body' in event ? event.body : event;

      let parsed: unknown = raw;
      try {
        parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (error: unknown) {
        logger.warn(
          {
            error: error instanceof Error ? error.message : String(error),
            eventIndex: i,
          },
          'Invalid JSON event - skipping',
        );
        continue;
      }

      // Log the parsed event for now
      logger.info(
        {
          eventIndex: i,
          event: parsed,
        },
        'Processing incident event',
      );

      // TODO: Add business logic integration here
      // - Validate event schema
      // - Call incident processor service
      // - Handle errors and retries
    }

    logger.info(
      {
        count: events.length,
        invocationId: context.invocationId,
        success: true,
      },
      'Successfully processed incident events batch',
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
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully...');
  process.exit(0);
});
