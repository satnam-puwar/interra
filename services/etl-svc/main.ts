import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import pino from 'pino';
import { getConfigFromEnvironment } from './config';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '.env') });
import { createETLServiceContainer, buildMediator } from './bootstrap';
import { buildServer } from '@adapters/http/server';
import { createTemporalWorker, runTemporalWorker } from '@adapters/temporal-worker/worker';
import { SERVICE_NAME } from './service-name';

const logger = pino({
  name: SERVICE_NAME,
  level: process.env.LOG_LEVEL || 'info',
});

async function main() {
  try {
    logger.info(`Starting ${SERVICE_NAME}...`);

    const config = getConfigFromEnvironment();
    logger.info('Configuration loaded', {
      port: config.server.port,
      nodeEnv: config.server.nodeEnv,
      temporalAddress: config.temporal.address,
      databaseUrl: config.db.pgConnectionString?.replace(/:[^:@]+@/, ':***@'), // Mask password
    });

    // Create DI container
    const diContainer = await createETLServiceContainer({ config, logger });

    // Build mediator
    const mediator = buildMediator(diContainer);
    logger.info('Mediator built successfully');

    // Start HTTP server
    const server = await buildServer({
      config,
      mediator,
      authorizationService: diContainer.authorizationService,
    });
    await server.listen({
      port: config.server.port,
      host: config.server.host,
    });
    logger.info(`HTTP server listening on ${config.server.host}:${config.server.port}`);

    // Start Temporal worker with repositories and Service Bus publishers
    const worker = await createTemporalWorker(
      config,
      {
        incidentWarehouseRepository: diContainer.incidentWarehouseRepository,
        incidentPublisher: diContainer.incidentPublisher,
        eventPublisher: diContainer.incidentPublisher, // Reuse incident publisher for events
      },
      logger,
    );
    logger.info('Temporal worker ready');

    // Run worker (this will block)
    await runTemporalWorker(worker, logger);
  } catch (error) {
    logger.error({ err: error }, 'Failed to start service');
    if (error instanceof Error) {
      logger.error(`Error message: ${error.message}`);
      logger.error(`Error stack: ${error.stack}`);
    }
    process.exit(1);
  }
}

main();
