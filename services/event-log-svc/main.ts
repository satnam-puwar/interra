/* v8 ignore start */
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import type { FastifyInstance } from 'fastify';
import { pino, type BaseLogger } from 'pino';
import { buildServer } from './adapters/http/server';
import { createEventLogServiceContainer, buildMediator, type EventLogServiceDIContainer } from './bootstrap';
import { getConfigFromEnvironment } from 'config/environment';

// Load environment variables from the .env file located in the current directory.
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
dotenv.config({ path: path.resolve(currentDirname, './.env') });

// Main function to start the server.
async function startServer(): Promise<void> {
  let fastify: FastifyInstance;
  let container: EventLogServiceDIContainer | undefined = undefined;

  try {
    // Build the Fastify server instance first to get the logger
    const logger: BaseLogger = pino();

    // Load and validate environment configuration
    const config = getConfigFromEnvironment();

    // Create DI container with logger
    container = await createEventLogServiceContainer({ logger, config });
    
    // Build mediator from container
    const mediator = buildMediator(container);

    // Build the final Fastify server instance using the container
    fastify = await buildServer({ config, diContainer: container, mediator });

    // Start Service Bus Consumer if available
    if (container.serviceBusConsumer != null) {
      try {
        await container.serviceBusConsumer.start();
        fastify.log.info('✅ ServiceBusConsumer started successfully');
      } catch (error) {
        fastify.log.warn('⚠️ Failed to start ServiceBusConsumer, continuing without it:', error);
      }
    }

    // Graceful shutdown handling
    const gracefulShutdown = async (signal: string): Promise<void> => {
      fastify.log.info(`Received ${signal}, shutting down gracefully...`);

      try {
        // Stop Service Bus Consumer first
        if (
          typeof container?.serviceBusConsumer?.started === 'boolean' &&
          container.serviceBusConsumer.started === true
        ) {
          fastify.log.info('Stopping ServiceBusConsumer...');
          await container.serviceBusConsumer.stop();
          fastify.log.info('ServiceBusConsumer stopped');
        }

        // Close Fastify server
        await fastify.close();
        fastify.log.info('Server closed');

        // Close database connection
        if (container?.databaseService != null) {
          await container.databaseService.close();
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
        fastify.log.info(`Event Log Service is now listening on ${address}`);
      },
    );
  } catch (error) {
    // Handle unexpected errors during server initialization.
    // Log the error to the console.
    console.error('Error starting server:', error);

    // Cleanup if needed
    if (container?.serviceBusConsumer?.started === true) {
      try {
        await container.serviceBusConsumer.stop();
      } catch (cleanupError) {
        console.error('Error during cleanup:', cleanupError);
      }
    }

    // Exit the process with a failure code.
    process.exit(1);
  }
}

// Execute the server startup function.
void startServer();
