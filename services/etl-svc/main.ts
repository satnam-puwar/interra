import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { Effect, pipe } from 'effect';
import pino from 'pino';
import { loadConfig } from './config';
import { createServiceLayersEffect, buildMediator } from './bootstrap';
import { buildServer } from '@adapters/http/server';
import { createTemporalWorker, runTemporalWorker } from '@adapters/temporal-worker/worker';
import { SERVICE_NAME } from './service-name';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '.env') });

const logger = pino({
  name: SERVICE_NAME,
  level: process.env.LOG_LEVEL || 'info',
});

/**
 * Start HTTP Server using Effect
 */
const startHttpServer = (config: any, mediator: any, authorizationService: any) =>
  Effect.tryPromise({
    try: async () => {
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
      return server;
    },
    catch: (error) => new Error(`Failed to start HTTP server: ${error}`),
  });

/**
 * Start Temporal Worker using Effect
 */
const startTemporalWorker = (config: any, diContainer: any) =>
  Effect.tryPromise({
    try: async () => {
      const worker = await createTemporalWorker(
        config,
        {
          db: diContainer.db,
          odsRepository: diContainer.odsRepository,
        },
        logger,
      );
      logger.info('Temporal worker ready');
      await runTemporalWorker(worker, logger);
    },
    catch: (error) => new Error(`Failed to start Temporal worker: ${error}`),
  });

/**
 * Main Effect Program
 */
const mainProgram = pipe(
  // Step 1: Load configuration
  Effect.sync(() => {
    logger.info(`Starting ${SERVICE_NAME}...`);
    return loadConfig();
  }),
  Effect.flatMap((configEffect) =>
    Effect.tryPromise({
      try: () => Effect.runPromise(configEffect),
      catch: (error) => new Error(`Failed to load config: ${error}`),
    }),
  ),
  Effect.tap((config) =>
    Effect.sync(() =>
      logger.info('Configuration loaded', {
        port: config.server.port,
        nodeEnv: config.server.nodeEnv,
        temporalAddress: config.temporal.address,
        databaseUrl: config.db.pgConnectionString?.replace(/:[^:@]+@/, ':***@'), // Mask password
      }),
    ),
  ),
  // Step 2: Create DI container with all services
  Effect.flatMap((config) =>
    pipe(
      createServiceLayersEffect(config, logger),
      Effect.map((diContainer) => ({ config, diContainer })),
    ),
  ),
  Effect.tap(() => Effect.sync(() => logger.info('\u2705 DI Container created successfully'))),
  // Step 3: Build mediator
  Effect.map(({ config, diContainer }) => ({
    config,
    diContainer,
    mediator: buildMediator(diContainer),
  })),
  Effect.tap(() => Effect.sync(() => logger.info('\u2705 Mediator built successfully'))),
  // Step 4: Start HTTP server
  Effect.flatMap(({ config, diContainer, mediator }) =>
    pipe(
      startHttpServer(config, mediator, diContainer.authorizationService),
      Effect.map((server) => ({ config, diContainer, server })),
    ),
  ),
  // Step 5: Start Temporal worker (blocks)
  Effect.flatMap(({ config, diContainer }) => startTemporalWorker(config, diContainer)),
  // Error handling
  Effect.catchAll((error) =>
    Effect.sync(() => {
      logger.error({ err: error }, 'Failed to start service');
      if (error instanceof Error) {
        logger.error(`Error message: ${error.message}`);
        logger.error(`Error stack: ${error.stack}`);
      }
      process.exit(1);
    }),
  ),
);

/**
 * Run the Effect program
 */
async function main() {
  try {
    await Effect.runPromise(mainProgram);
  } catch (error) {
    logger.error({ err: error }, 'Uncaught error in main');
    process.exit(1);
  }
}

main();
