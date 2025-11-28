import { buildServer } from '@adapters/http/server';
import { getConfigFromEnvironment } from '@src/config';
import * as dotenv from 'dotenv';
import type { FastifyInstance } from 'fastify';
import path from 'path';
import pino, { type BaseLogger } from 'pino';
import { fileURLToPath } from 'url';
import { type NotificationServiceDIContainer, buildMediator, createNotificationServiceContainer } from './bootstrap';

// Load environment variables from the .env file located in the current directory.
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
dotenv.config({ path: path.resolve(currentDirname, './.env') });

// Main function to start the server.
async function startServer(): Promise<void> {
  let fastify: FastifyInstance;
  let container: NotificationServiceDIContainer | undefined = undefined;

  try {
    // Build the Fastify server instance first to get the logger
    const logger: BaseLogger = pino();

    // Load and validate environment configuration
    const config = getConfigFromEnvironment();
    container = await createNotificationServiceContainer({ logger, config });
    const mediator = buildMediator(container);

    // Build the Fastify server instance using the buildServer function.
    fastify = await buildServer({
      config,
      diContainer: container,
      mediator,
    });

    // Graceful shutdown handling
    const gracefulShutdown = async (signal: string): Promise<void> => {
      fastify.log.info(`Received ${signal}, shutting down gracefully...`);

      try {
        // Close Fastify server
        await fastify.close();
        fastify.log.info('Server closed');

        // Close database connection
        if (container?.dbService != null) {
          await container.dbService?.close();
          fastify.log.info('Database connection closed');
        }

        process.exit(0);
      } catch (error) {
        fastify.log.error('Error during graceful shutdown:', error);
        process.exit(1);
      }
    };

    // Register signal handlers
    process.on('SIGTERM', async () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', async () => gracefulShutdown('SIGINT'));

    // Start the server and listen on the specified port and host.
    void fastify.listen(
      {
        port: config.server.port,
        host: '0.0.0.0', // Host is set to allow connections from all network interfaces.
      },
      (err: Error | null, address: string) => {
        // Handle errors during server startup.
        if (err != null) {
          fastify.log.error(err); // Log the error using Fastify's logger.
          process.exit(1); // Exit the process with a failure code.
        }
        // Log the server's listening address.
        fastify.log.info(`Notification Service is now listening on ${address}`);
      },
    );
  } catch (error) {
    // Handle unexpected errors during server initialization.
    // Log the error to the console.
    console.error('Error starting server:', error);

    // Exit the process with a failure code.
    process.exit(1);
  }
}

// Execute the server startup function.
void startServer();
