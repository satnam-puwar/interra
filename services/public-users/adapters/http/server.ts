// Import necessary modules and types
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import authRoutes from './routes/auth';
import { createPublicUsersAPIContainer } from '../../di';
import { errorHandlerPlugin } from '@intterra/http';
import externalAuthRoutes from './routes/external-auth';
import policiesRoutes from './routes/policies';
import notificationRoutes from './routes/notification-settings';
import { globalAuthMiddleware } from '@intterra/http/middleware/auth-middleware';
import locationRoutes from './routes/location';
import { publicAuthMiddleware } from '@intterra/http/middleware/public-auth-middleware';
import userRoutes from './routes/user';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Create dependency injection container
  const diContainer = await createPublicUsersAPIContainer();

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer, // Provides access to the DI container globally
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer, // Provides access to the DI container per request
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  await fastify.register(import('@fastify/cors'), {
    origin: (process.env['ALLOWED-ORIGINS'] ?? process.env.ALLOWED_ORIGINS)?.split(',') ?? [
      'http://localhost:3000',
    ],

    credentials: true, // Enable credentials for CORS
  });

  // Register routes without global auth
  // Apply auth middleware to all routes except docs
  fastify.addHook('onRequest', async (request, reply) => {
    // Skip auth for docs routes
    if (request.url.startsWith('/docs')) {
      return;
    }
    return publicAuthMiddleware(request, reply);
  });
  // Register authentication routes with the '/auth' prefix
  fastify.register(authRoutes, { prefix: '/auth' });
  fastify.register(externalAuthRoutes, { prefix: '/auth' });
  fastify.register(policiesRoutes, { prefix: '/policies' });
  fastify.register(notificationRoutes, { prefix: '/user' });
  fastify.register(userRoutes, { prefix: '/user' });
  fastify.register(policiesRoutes, { prefix: '/policies' }); // Register policies routes with the '/policies' prefix
  fastify.register(locationRoutes, { prefix: '/user' }); // Register policies routes with the '/policies' prefix

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
