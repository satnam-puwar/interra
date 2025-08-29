// Import necessary modules and types
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { type AppTokenPayloadDTO, errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createPublicUsersAPIContainer } from '../../di';
import authRoutes from './routes/auth';
import externalAuthRoutes from './routes/external-auth';
import locationRoutes from './routes/location';
import policiesRoutes from './routes/policies';
import userRoutes from './routes/user';
import { UnauthorizedError } from '@intterra/errors';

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
    origin: ((): string[] => {
      const raw = process.env['ALLOWED-ORIGINS'] ?? process.env.ALLOWED_ORIGINS;
      return raw != null && raw.trim() !== '' ? raw.split(',') : ['http://localhost:3000'];
    })(),
    credentials: true,
  });

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs routes
    ignoreRoute: (request: FastifyRequest) => {
      return request.url.startsWith('/docs');
    },
    validateToken: async (token: string, payload: AppTokenPayloadDTO) => {
      const { userService } = diContainer;

      // verify the token is still active
      if (!(await userService.isTokenStillActive(token))) {
        throw new UnauthorizedError('Access token is not valid or has been revoked');
      }

      // verify the payload has a valid userId
      if (!payload.userId) {
        throw new UnauthorizedError('Invalid token payload missing userId');
      }

      return true;
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  // Register authentication routes with the '/auth' prefix
  fastify.register(authRoutes, { prefix: '/auth' });
  fastify.register(externalAuthRoutes, { prefix: '/auth' });
  fastify.register(userRoutes, { prefix: '/user' });
  fastify.register(policiesRoutes, { prefix: '/policies' });
  fastify.register(locationRoutes, { prefix: '/user' });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
