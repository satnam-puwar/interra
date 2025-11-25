import type { FastifyInstance } from 'fastify';
import type { Worker } from '@temporalio/worker';
import { buildServer } from '@adapters/http/server';
import { createTemporalWorker, runTemporalWorker } from '@adapters/temporal-worker/worker';
import { getConfigFromEnvironment } from '@src/config';
import * as dotenv from 'dotenv';
import path from 'path';
import pino from 'pino';
import { buildMediator, createCadServiceContainer } from './bootstrap';

// Load environment variables from the .env file located in the current directory.
dotenv.config({ path: path.resolve(__dirname, './.env') });

// Create logger
const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

/**
 * Parse command-line arguments to determine run mode
 */
function getRunMode(): 'server' | 'worker' | 'both' {
  const args = process.argv.slice(2);
  const modeArg = args.find(arg => arg.startsWith('--mode='));
  if (modeArg != null) {
    const [, mode] = modeArg.split('=');
    if (mode === 'server' || mode === 'worker' || mode === 'both') {
      return mode;
    }
  }
  return 'server'; // Default to server-only mode
}

/**
 * Start HTTP Server
 */
async function startHttpServer(config: ReturnType<typeof getConfigFromEnvironment>): Promise<FastifyInstance | null> {
  const diContainer = await createCadServiceContainer({ config });
  const mediator = buildMediator(diContainer);

  const fastify = await buildServer({
    config,
    diContainer,
    mediator,
  });

  await fastify.listen({
    port: config.server.port,
    host: '0.0.0.0',
  });

  logger.info(`✅ HTTP server listening on 0.0.0.0:${config.server.port}`);
  return fastify;
}

/**
 * Start Temporal Worker
 */
async function startTemporalWorker(config: ReturnType<typeof getConfigFromEnvironment>): Promise<Worker> {
  const worker = await createTemporalWorker(
    {
      temporal: config.temporal,
    },
    {}, // Add dependencies as needed
    logger,
  );
  logger.info('✅ Temporal worker created');

  // Start worker in background (non-blocking)
  void runTemporalWorker(worker, logger).catch((error: unknown) => {
    logger.error({ err: error }, 'Temporal worker failed');
    process.exit(1);
  });

  return worker;
}

/**
 * Main function to start the service
 */
async function main(): Promise<void> {
  try {
    const config = getConfigFromEnvironment();
    const mode = getRunMode();

    logger.info(`Starting CAD Service in ${mode} mode...`);

    let server: FastifyInstance | null = null;
    let worker: Worker | null = null;

    if (mode === 'server' || mode === 'both') {
      server = await startHttpServer(config);
    }

    if (mode === 'worker' || mode === 'both') {
      worker = await startTemporalWorker(config);
    }

    // Setup graceful shutdown
    const gracefulShutdown = async (signal: string): Promise<void> => {
      logger.info(`Received ${signal}, starting graceful shutdown...`);

      if (server != null) {
        await server.close();
        logger.info('HTTP server closed');
      }

      if (worker != null) {
        worker.shutdown();
        logger.info('Temporal worker shutdown initiated');
      }

      process.exit(0);
    };

    process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error({ err: error }, 'Error starting CAD Service');
    process.exit(1);
  }
}

// Execute the startup function
void main();
