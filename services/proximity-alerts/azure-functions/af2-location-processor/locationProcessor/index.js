const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'proximity-alerts-af2' },
});

let container = null;

/**
 * Azure Function entrypoint for Event Hub trigger.
 * @param {import('@azure/functions').Context} context
 * @param {any[]} events
 */
module.exports = async function (context, events) {
  try {
    const partitionId =
      context && context.bindingData && context.bindingData.partitionContext
        ? context.bindingData.partitionContext.partitionId
        : undefined;

    logger.info(
      { count: Array.isArray(events) ? events.length : 0, partitionId },
      'Received location events',
    );

    if (!Array.isArray(events) || events.length === 0) {
      logger.info("No events in batch; nothing to process");
      return;
    }

    // Initialize container if not already done
    if (!container) {
      try {
  // Load compiled DI bundle (esbuild output) - path relative to function folder
  const { createProximityAlertsContainer } = require('../_compiled/di.js');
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
};
