/* v8 ignore start */
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import { globalAuthMiddleware } from '@intterra/http/middleware/auth-middleware';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import oauth2Routes from './routes/oauth2';
import intterraTenantRoutes from './routes/tenants';
import { createIdentityServiceContainer } from '../../di';
import { errorHandlerPlugin } from '@intterra/http';
import userRoutes from './routes/users';
import { ConfigurationError } from '@intterra/errors';
import healthRoutes from './routes/health';
import groupRoutes from './routes/groups';
import roleRoutes from './routes/roles';
import moduleRoutes from './routes/modules';
import userMfaRoutes from './routes/user-mfa';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  if (process.env['JWT-SECRET'] === undefined || process.env['JWT-SECRET'] === '')
    throw new ConfigurationError('JWT-SECRET must be set');
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Core API',
        version: '1.0.0',
      },
    },
  });

  if (process.env['NODE-ENV'] !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'none',
        deepLinking: false,
      },
    });
  }

  // Create dependency injection container
  const diContainer = await createIdentityServiceContainer();

  fastify.decorateRequest('userPayload', undefined);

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
  const corsOrigins = process.env['ALLOWED-ORIGINS']?.split(',');
  if (!Array.isArray(corsOrigins) || corsOrigins.length === 0)
    throw new ConfigurationError('ALLOWED-ORIGINS must be set');
  await fastify.register(import('@fastify/cors'), {
    origin: corsOrigins,
    credentials: true, // Enable credentials for CORS
  });

  // Apply auth middleware to all routes except docs
  fastify.addHook('onRequest', async (request, reply) => {
    // Skip auth for docs routes
    if (request.url.startsWith('/docs')) {
      return;
    }
    return globalAuthMiddleware(request, reply);
  });
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(oauth2Routes, { prefix: '/oauth2' });
  fastify.register(intterraTenantRoutes, { prefix: '/tenants' });
  fastify.register(userRoutes, { prefix: '/users' });
  fastify.register(groupRoutes, { prefix: '/groups' });
  fastify.register(roleRoutes, { prefix: '/roles' });
  fastify.register(moduleRoutes, { prefix: '/modules' });
  fastify.register(userMfaRoutes, { prefix: '/userMfa' });
  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
