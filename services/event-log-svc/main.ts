/* v8 ignore start */
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables from the .env file located in the current directory.
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
dotenv.config({ path: path.resolve(currentDirname, './.env') });

import { buildServer } from './adapters/http/server';
import { createEventLogServiceContainer } from './di';

// Main function to start the server.
async function startServer(): Promise<void> {
  try {
    // Create DI container
    const container = await createEventLogServiceContainer();

    // Build the Fastify server instance using the buildServer function.
    const fastify = await buildServer(container);

    // Start the server and listen on the specified port and host.
    fastify.listen(
      {
        port: parseInt(process.env.PORT ?? '3003'), // Port is retrieved from environment variables or defaults to 3003.
        host: '0.0.0.0', // Host is set to allow connections from all network interfaces.
      },
      (err, address) => {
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
    console.error('Error starting server:', error); // Log the error to the console.
    process.exit(1); // Exit the process with a failure code.
  }
}

// Execute the server startup function.
void startServer();
