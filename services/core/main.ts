/* v8 ignore start */
import { buildServer } from './adapters/http/server';

async function startServer(): Promise<any> {
  try {
    const fastify = await buildServer();

    // Start listening for incoming requests
    fastify.listen({ port: 3000, host: '0.0.0.0' }, (err, address) => {
      if (err != null) {
        fastify.log.error(err);
        process.exit(1);
      }
      fastify.log.info(`Server is now listening on ${address}`);
    });
  } catch (error) {
    console.error('Error starting server:', error);
    process.exit(1);
  }
}

// Execute the async function
void startServer();
