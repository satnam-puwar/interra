import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import pino from 'pino';
import type { FastifyInstance } from 'fastify';
import type { Worker } from '@temporalio/worker';
import { loadConfig } from './config';
import type { ServiceConfig } from './config';
import { createServiceLayers, buildMediator } from './bootstrap';
import type { ETLServiceDIContainer } from './bootstrap';
import { buildServer } from '@adapters/http/server';
import { createTemporalWorker, runTemporalWorker } from '@adapters/worker/worker';
import { SERVICE_NAME } from './service-name';

// Load .env from the service directory
loadDotenv({ path: resolve(__dirname, '.env') });

const logger = pino({
  name: SERVICE_NAME,
  level: process.env.LOG_LEVEL ?? 'info',
});

type RunMode = 'server' | 'worker' | 'both';

/**
 * Parse command-line arguments to determine run mode
 */
function parseRunMode(): RunMode {
  const args = process.argv.slice(2);
  const modeArg = args.find(arg => arg.startsWith('--mode='));

  if (modeArg != null) {
    const mode = modeArg.split('=')[1] as RunMode;
    if (['server', 'worker', 'both'].includes(mode)) {
      return mode;
    }
    logger.warn(`Invalid mode "${mode}", defaulting to "both"`);
  }

  return 'both';
}

/**
 * Start HTTP Server
 */
async function startHttpServer(
  config: ServiceConfig,
  diContainer: ETLServiceDIContainer,
  mediator: ReturnType<typeof buildMediator>,
): Promise<FastifyInstance> {
  const server = await buildServer({
    config,
    authorizationService: diContainer.authorizationService,
    mediator,
  });
  await server.listen({
    port: config.server.port,
    host: config.server.host,
  });
  logger.info(`✅ HTTP server listening on ${config.server.host}:${config.server.port}`);
  return server;
}

/**
 * Start Temporal Worker (non-blocking)
 *
 * Database dependencies will be added in next PR
 * @param onFailure - Optional callback to handle worker failure (for coordinated shutdown in "both" mode)
 */
async function startTemporalWorker(
  config: ServiceConfig,
  _diContainer: ETLServiceDIContainer,
  onFailure?: (error: unknown) => void,
): Promise<Worker> {
  const worker = await createTemporalWorker(
    config,
    {
      // Dependencies will be passed here
    },
    logger,
  );
  logger.info('✅ Temporal worker created');

  // Start worker in background (non-blocking)
  void runTemporalWorker(worker, logger).catch((error: unknown) => {
    logger.error({ err: error }, 'Temporal worker failed');
    if (onFailure != null) {
      onFailure(error);
    } else {
      // Worker-only mode: exit immediately
      process.exit(1);
    }
  });

  return worker;
}

/**
 * Start Temporal Worker (blocking - for worker-only mode)
 */
async function startTemporalWorkerBlocking(
  config: ServiceConfig,
  _diContainer: ETLServiceDIContainer,
): Promise<Worker> {
  const worker = await createTemporalWorker(
    config,
    {
      // Dependencies will be passed here
    },
    logger,
  );
  logger.info('✅ Temporal worker created');
  return worker;
}

/**
 * Initialize common service layers
 * Creates Temporal client in all modes (server may need to trigger workflows)
 */
async function initializeService(mode: RunMode): Promise<{
  config: ServiceConfig;
  diContainer: ETLServiceDIContainer;
  mediator: ReturnType<typeof buildMediator>;
}> {
  logger.info(`Starting ${SERVICE_NAME} in ${mode.toUpperCase()} mode...`);
  const config = loadConfig();

  const logData: Record<string, unknown> = {
    nodeEnv: config.server.nodeEnv,
    temporalAddress: config.temporal.address,
    databaseUrl: config.db.pgConnectionString?.replace(/:[^:@]+@/, ':***@'),
  };

  if (mode === 'server' || mode === 'both') {
    logData.port = config.server.port;
  }

  logger.info('Configuration loaded', logData);

  // Create DI container (Temporal client created in all modes)
  const diContainer = await createServiceLayers(config, logger);
  logger.info('✅ DI Container created successfully');

  // Build mediator
  const mediator = buildMediator(diContainer);
  logger.info('✅ Mediator built successfully');

  return { config, diContainer, mediator };
}

/**
 * Close database connection (placeholder for PR #2)
 */
async function closeDatabaseConnection(_diContainer: ETLServiceDIContainer): Promise<void> {
  // TODO: Close database connection when added in PR #2
  // if (diContainer?.db != null) {
  //   await diContainer.db.destroy();
  //   logger.info('✅ Database connection closed');
  // }
}

/**
 * Cleanup resources on error
 */
async function cleanupOnError(
  worker: Worker | undefined,
  fastify: FastifyInstance | undefined,
  diContainer: ETLServiceDIContainer | undefined,
): Promise<void> {
  if (worker != null) {
    try {
      worker.shutdown();
    } catch (cleanupError) {
      logger.error({ err: cleanupError }, 'Error shutting down worker');
    }
  }

  if (fastify != null) {
    try {
      await fastify.close();
    } catch (cleanupError) {
      logger.error({ err: cleanupError }, 'Error closing server');
    }
  }

  if (diContainer != null) {
    try {
      await closeDatabaseConnection(diContainer);
    } catch (cleanupError) {
      logger.error({ err: cleanupError }, 'Error closing database');
    }
  }
}

/**
 * Run server only mode
 */
async function runServerOnly(): Promise<void> {
  let fastify: FastifyInstance | undefined;
  let diContainer: ETLServiceDIContainer | undefined;

  try {
    const { config, diContainer: container, mediator } = await initializeService('server');
    diContainer = container;

    // Start HTTP server
    fastify = await startHttpServer(config, diContainer, mediator);

    // Graceful shutdown handling
    const gracefulShutdown = async (signal: string): Promise<void> => {
      logger.info(`Received ${signal}, shutting down server gracefully...`);

      try {
        if (fastify != null) {
          await fastify.close();
          logger.info('✅ Server closed');
        }

        await closeDatabaseConnection(diContainer!);
        process.exit(0);
      } catch (error) {
        logger.error({ err: error }, 'Error during graceful shutdown');
        process.exit(1);
      }
    };

    // Register signal handlers
    process.on('SIGTERM', async () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', async () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error({ err: error }, 'Failed to start server');
    if (error instanceof Error) {
      logger.error(`Error message: ${error.message}`);
      logger.error(`Error stack: ${error.stack}`);
    }

    await cleanupOnError(undefined, fastify, diContainer);
    process.exit(1);
  }
}

/**
 * Run worker only mode
 */
async function runWorkerOnly(): Promise<void> {
  let worker: Worker | undefined;
  let diContainer: ETLServiceDIContainer | undefined;

  try {
    const { config, diContainer: container } = await initializeService('worker');
    diContainer = container;

    // Start Temporal worker (blocking)
    worker = await startTemporalWorkerBlocking(config, diContainer);

    // Graceful shutdown handling
    const gracefulShutdown = async (signal: string): Promise<void> => {
      logger.info(`Received ${signal}, shutting down worker gracefully...`);

      try {
        if (worker != null) {
          logger.info('Stopping Temporal worker...');
          worker.shutdown();
          logger.info('✅ Temporal worker stopped');
        }

        await closeDatabaseConnection(diContainer!);
        process.exit(0);
      } catch (error) {
        logger.error({ err: error }, 'Error during graceful shutdown');
        process.exit(1);
      }
    };

    // Register signal handlers
    process.on('SIGTERM', async () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', async () => gracefulShutdown('SIGINT'));

    // Run worker (blocks)
    await runTemporalWorker(worker, logger);
  } catch (error) {
    logger.error({ err: error }, 'Failed to start worker');
    if (error instanceof Error) {
      logger.error(`Error message: ${error.message}`);
      logger.error(`Error stack: ${error.stack}`);
    }

    await cleanupOnError(worker, undefined, diContainer);
    process.exit(1);
  }
}

/**
 * Run both server and worker
 */
async function runBoth(): Promise<void> {
  let fastify: FastifyInstance | undefined;
  let worker: Worker | undefined;
  let diContainer: ETLServiceDIContainer | undefined;
  let isShuttingDown = false;

  try {
    const { config, diContainer: container, mediator } = await initializeService('both');
    diContainer = container;

    // Graceful shutdown handling (defined before starting components)
    const gracefulShutdown = async (signal: string, reason?: string): Promise<void> => {
      // Prevent multiple shutdown calls
      if (isShuttingDown) {
        logger.warn('Shutdown already in progress, ignoring signal');
        return;
      }
      isShuttingDown = true;

      const shutdownReason = reason != null ? ` (${reason})` : '';
      logger.info(`Received ${signal}, shutting down gracefully...${shutdownReason}`);

      try {
        // Shutdown Temporal worker first
        if (worker != null) {
          logger.info('Stopping Temporal worker...');
          worker.shutdown();
          logger.info('✅ Temporal worker stopped');
        }

        // Close Fastify server
        if (fastify != null) {
          await fastify.close();
          logger.info('✅ Server closed');
        }

        await closeDatabaseConnection(diContainer!);
        process.exit(0);
      } catch (error) {
        logger.error({ err: error }, 'Error during graceful shutdown');
        process.exit(1);
      }
    };

    // Start HTTP server
    fastify = await startHttpServer(config, diContainer, mediator);

    // Start Temporal worker with coordinated shutdown on failure
    worker = await startTemporalWorker(config, diContainer, (error: unknown) => {
      logger.error(
        { err: error },
        '🔴 Temporal worker failed - triggering coordinated shutdown of both server and worker',
      );
      // Trigger graceful shutdown of both components
      void gracefulShutdown('WORKER_FAILURE', 'worker component failed');
    });

    // Register signal handlers
    process.on('SIGTERM', async () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', async () => gracefulShutdown('SIGINT'));

    logger.info('✅ Service running in BOTH mode - HTTP server and Temporal worker active');
  } catch (error) {
    logger.error({ err: error }, 'Failed to start service');
    if (error instanceof Error) {
      logger.error(`Error message: ${error.message}`);
      logger.error(`Error stack: ${error.stack}`);
    }

    await cleanupOnError(worker, fastify, diContainer);
    process.exit(1);
  }
}

/**
 * Main Program
 */
async function main(): Promise<void> {
  const mode = parseRunMode();
  logger.info(`Run mode: ${mode}`);

  switch (mode) {
    case 'server':
      await runServerOnly();
      break;
    case 'worker':
      await runWorkerOnly();
      break;
    case 'both':
      await runBoth();
      break;
  }
}

void main();
