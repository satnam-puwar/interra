import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { ServiceConfig } from '@src/config';
import { healthRoutes } from '@features/health/routes';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { IAuthorizationService } from '@intterra/authz';
import type { ETLServiceMediator } from '@src/bootstrap';

export async function buildServer(opts: {
  config: ServiceConfig;
  authorizationService: IAuthorizationService;
  mediator: ETLServiceMediator;
}): Promise<FastifyInstance> {
  const { config, authorizationService, mediator } = opts;

  const fastify = Fastify({
    logger: {
      level: config.server.nodeEnv === 'production' ? 'info' : 'debug',
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Set custom error handler
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS
  await fastify.register(cors, {
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g., mobile apps, curl, Postman)
      if (origin === null || origin === undefined) {
        callback(null, true);
        return;
      }

      // Check if origin is in whitelist
      const { corsOrigins } = config.server;

      // Explicit wildcard support (e.g., CORS_ORIGINS="*") – recommended only for dev
      if (corsOrigins.includes('*') || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error('Not allowed by CORS'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Apply authentication middleware (will create mock principal when auth disabled)
  fastify.register(fastifyAuthn, {
    // Skip auth for health routes
    ignoreRoute: (request: FastifyRequest) => {
      return request.url.startsWith('/health');
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService,
  });

  // Register routes
  await fastify.register(healthRoutes, { mediator, prefix: '/health' });
  // PR #3 will add:
  // await fastify.register(integrationProfileRoutes, { mediator, prefix: '/integration-profiles' });

  await fastify.ready();
  return fastify;
}
