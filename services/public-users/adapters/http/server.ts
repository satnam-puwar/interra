// Import necessary modules and types
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createPublicUsersAPIContainer } from '../../di';
import authRoutes from './routes/auth';
import externalAuthRoutes from './routes/external-auth';
import policiesRoutes from './routes/policies';
import notificationRoutes from './routes/notification-settings';
import locationRoutes from './routes/location';
import userRoutes from './routes/user';
import { validateToken } from './validate-token';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Create dependency injection container
  const diContainer = await createPublicUsersAPIContainer();

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer,
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  await fastify.register(import('@fastify/cors'), {
    origin: ((): true | string[] => {
      const raw = process.env['ALLOWED-ORIGINS'] ?? process.env.ALLOWED_ORIGINS;
      if (raw == null || raw.trim() === '') return ['http://localhost:3000'];
      const list = raw
        .split(',')
        .map(o => o.trim())
        .filter(Boolean);
      // Dev convenience: ALLOWED_ORIGINS="*" (or "true") => reflect request origin
      if (list.length === 1 && (list[0] === '*' || list[0].toLowerCase() === 'true')) return true;
      return list;
    })(),
    credentials: true,
  });

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs routes and static assets
    ignoreRoute: (request: FastifyRequest) => {
      return (
        request.url.startsWith('/docs') ||
        request.url === '/.favicon.ico' ||
        request.url === '/robots.txt'
      );
    },
    validateToken: validateToken,
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  // Register authentication routes with the '/auth' prefix
  fastify.register(authRoutes, { prefix: '/auth' });
  fastify.register(externalAuthRoutes, { prefix: '/auth' });
  fastify.register(policiesRoutes, { prefix: '/policies' });
  fastify.register(notificationRoutes, { prefix: '/user' });
  fastify.register(userRoutes, { prefix: '/user' });
  fastify.register(locationRoutes, { prefix: '/user' });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
