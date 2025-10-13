const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'proximity-alerts-af2' },
});

/**
 * Azure Function entrypoint for Event Hub trigger.
 * @param {import('@azure/functions').Context} context
 * @param {any[]} events
 */
module.exports = async function (context, events) {
  try {
    const partitionId =
      context &&
      context.bindingData &&
      context.bindingData.partitionContext
        ? context.bindingData.partitionContext.partitionId
        : undefined;
    logger.info(
      { count: Array.isArray(events) ? events.length : 0, partitionId },
      'Received location events',
    );

    if (!Array.isArray(events) || events.length === 0) {
      return;
    }

    for (const evt of events) {
      logger.debug(
        { properties: evt.properties, systemProperties: evt.systemProperties },
        'Event metadata',
      );
    }
  } catch (err) {
    logger.error({ err }, 'AF2 handler error');
    throw err;
  }
};
