/* v8 ignore start */
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import { globalAuthMiddleware } from '@intterra/http/middleware/auth-middleware';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import oauth2Routes from './routes/oauth2';
import intterraTenantRoutes from './routes/tenants';
import { createIntterraCommercialAPIContainer } from '../../di';
import { errorHandlerPlugin } from '@intterra/http';
import userRoutes from './routes/users';
import { ConfigurationError } from '@intterra/errors';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  if (process.env.JWT_SECRET === undefined || process.env.JWT_SECRET === '') throw new ConfigurationError('JWT_SECRET must be set');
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
  const corsOrigins = process.env.ALLOWED_ORIGINS?.split(',');
  if (!Array.isArray(corsOrigins) || corsOrigins.length === 0) throw new ConfigurationError('ALLOWED_ORIGINS must be set');
  await fastify.register(import('@fastify/cors'), {
    origin: corsOrigins,
    credentials: true, // Enable credentials for CORS
  });

  fastify.addHook('onRequest', globalAuthMiddleware);
  fastify.register(oauth2Routes, { prefix: '/oauth2' });
  fastify.register(intterraTenantRoutes, { prefix: '/tenants' });
  fastify.register(userRoutes, { prefix: '/users' });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}