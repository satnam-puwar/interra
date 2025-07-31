// Import necessary modules and types
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import { globalAuthMiddleware } from '@intterra/http/middleware/auth-middleware';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import oauth2Routes from './routes/oauth2';
import intterraTenantRoutes from './routes/tenants';
import { createIntterraCommercialAPIContainer } from '../../di';
import { errorHandlerPlugin } from '@intterra/http';
import userRoutes from './routes/users';


// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {

  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();


  // Create dependency injection container
  const diContainer = await createIntterraCommercialAPIContainer();

  fastify.decorateRequest('userPayload', undefined);

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer // Provides access to the DI container globally
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer // Provides access to the DI container per request
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);


  // Register CORS plugin to handle cross-origin requests
  await fastify.register(import('@fastify/cors'), {
    origin: process.env.ALLOWED_ORIGINS?.split(',') ? process.env.ALLOWED_ORIGINS?.split(',') : ['http://localhost:3000'], // Allowed origins for CORS
    credentials: true, // Enable credentials for CORS
  });


  // Register authentication routes with the '/auth' prefix
  // fastify.register(authRoutes, { prefix: '/auth' });
  fastify.addHook('onRequest', globalAuthMiddleware);
  // fastify.get('/health', { config: { skipAuth: true } }, async () => {
  //   return { ok: true };
  // });
  fastify.register(oauth2Routes, { prefix: '/api/auth' });
  fastify.register(intterraTenantRoutes, { prefix: '/api/intterra/tenant' });
  fastify.register(userRoutes, { prefix: '/api/intterra/user' });



  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}