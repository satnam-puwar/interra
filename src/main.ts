import { buildServer } from './adapters/inbound/http/core-api/server';

// TODO: This was only to get a working example. DO NOT USE
try {
  const fastify = await buildServer();

  // Ensure all plugins are loaded
  await fastify.ready();
  fastify.swagger();

  // Start listening for incoming requests
  fastify.listen({ port: 3000 }, (err, address) => {
    if (err) {
      fastify.log.error(err);
      process.exit(1);
    }
    fastify.log.info(`Server is now listening on ${address}`);
  });
} catch (error) {
  console.error('Error starting server:', error);
  process.exit(1);
}
