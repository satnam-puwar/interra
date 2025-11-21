import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import pino from 'pino';
import { loadConfig } from './config';
import type { ServiceConfig } from './config';
import { createServiceLayers, buildMediator } from './bootstrap';
import type { ETLServiceDIContainer, ETLServiceMediator } from './bootstrap';
import { buildServer } from '@adapters/http/server';
import { createTemporalWorker, runTemporalWorker } from '@adapters/temporal-worker/worker';
import { SERVICE_NAME } from './service-name';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '.env') });

const logger = pino({
  name: SERVICE_NAME,
  level: process.env.LOG_LEVEL ?? 'info',
});

/**
 * Start HTTP Server
 */
async function startHttpServer(
  config: ServiceConfig,
  mediator: ETLServiceMediator,
  authorizationService: ETLServiceDIContainer['authorizationService'],
): Promise<void> {
  const server = await buildServer({
    config,
    mediator,
    authorizationService,
  });
  await server.listen({
    port: config.server.port,
    host: config.server.host,
  });
  logger.info(`HTTP server listening on ${config.server.host}:${config.server.port}`);
}

/**
 * Start Temporal Worker
 * 
 * Database dependencies will be added in next PR
 */
async function startTemporalWorker(config: ServiceConfig, _diContainer: ETLServiceDIContainer): Promise<void> {
  const worker = await createTemporalWorker(
    config,
    {
      // Dependencies will be passed here
    },
    logger,
  );
  logger.info('Temporal worker ready');
  await runTemporalWorker(worker, logger);
}

/**
 * Main Program
 */
async function main(): Promise<void> {
  try {
    // Step 1: Load configuration
    logger.info(`Starting ${SERVICE_NAME}...`);
    const config = loadConfig();

    logger.info('Configuration loaded', {
      port: config.server.port,
      nodeEnv: config.server.nodeEnv,
      temporalAddress: config.temporal.address,
      databaseUrl: config.db.pgConnectionString?.replace(/:[^:@]+@/, ':***@'), // Mask password
    });

    // Step 2: Create DI container with all services
    const diContainer = await createServiceLayers(config, logger);
    logger.info('✅ DI Container created successfully');

    // Step 3: Build mediator
    const mediator = buildMediator(diContainer);
    logger.info('✅ Mediator built successfully');

    // Step 4: Start HTTP server
    await startHttpServer(config, mediator, diContainer.authorizationService);

    // Step 5: Start Temporal worker (blocks)
    await startTemporalWorker(config, diContainer);
  } catch (error) {
    logger.error({ err: error }, 'Failed to start service');
    if (error instanceof Error) {
      logger.error(`Error message: ${error.message}`);
      logger.error(`Error stack: ${error.stack}`);
    }
    process.exit(1);
  }
}

void main();
