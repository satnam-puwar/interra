import { buildServer } from '@adapters/http/server';
import { getConfigFromEnvironment } from '@src/config';
import * as dotenv from 'dotenv';
import path from 'path';
import { buildMediator, createAttachmentServiceContainer } from './bootstrap';

// Load environment variables from the .env file located in the current directory.
dotenv.config({ path: path.resolve(__dirname, './.env') });

// Main function to start the server.
async function startServer(): Promise<void> {
  try {
    // Load and validate environment configuration
    const config = getConfigFromEnvironment();
    const diContainer = await createAttachmentServiceContainer({ config });
    const mediator = buildMediator(diContainer);

    // Build the Fastify server instance using the buildServer function.
    const fastify = await buildServer({
      config,
      diContainer,
      mediator,
    });

    // Start the server and listen on the specified port and host.
    fastify.listen(
      {
        port: config.server.port,
        host: '0.0.0.0', // Host is set to allow connections from all network interfaces.
      },
      (err, address) => {
        // Handle errors during server startup.
        if (err != null) {
          fastify.log.error(err); // Log the error using Fastify's logger.
          process.exit(1); // Exit the process with a failure code.
        }
        // Log the server's listening address.
        fastify.log.info(`Attachment Service is now listening on ${address}`);
      },
    );

    process.on('SIGTERM', async () => {
      await fastify.close();
    });

    process.on('SIGINT', async () => {
      await fastify.close();
    });
  } catch (error) {
    // Handle unexpected errors during server initialization.
    console.error('Error starting server:', error); // Log the error to the console.
    process.exit(1); // Exit the process with a failure code.
  }
}

// Execute the server startup function.
void startServer();
