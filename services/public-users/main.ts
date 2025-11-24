/* v8 ignore start */
import * as dotenv from 'dotenv';
import path from 'path';
import pino, { type BaseLogger } from 'pino';
import { buildServer } from './adapters/http/server';
import { getConfigFromEnvironment } from './config';
import { createPublicUsersAPIContainer } from '@src/di';

// Load environment variables from the .env file located in the current directory.
dotenv.config({ path: path.resolve(__dirname, './.env') });

// Main function to start the server.
async function startServer(): Promise<void> {
  try {
    // Build the Fastify server instance using the buildServer function.
    const logger: BaseLogger = pino();
    const config = getConfigFromEnvironment();
    const container = await createPublicUsersAPIContainer({ config, logger });

    const fastify = await buildServer({ config, diContainer: container });

    // Graceful shutdown handling
    const gracefulShutdown = async (signal: string): Promise<void> => {
      fastify.log.info(`Received ${signal}, shutting down gracefully...`);

      try {
        // Close Fastify server
        await fastify.close();
        fastify.log.info('Server closed');

        // Close the event log publisher
        if (container?.locationEventPublisher != null) {
          await container.locationEventPublisher?.close();
          fastify.log.info('Event log publisher connection closed');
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
        fastify.log.info(`Public Users API is now listening on ${address}`);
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
