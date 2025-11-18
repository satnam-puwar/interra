import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { ServiceConfig } from '@src/config';
import { healthRoutes } from '@features/health/routes';
import { workflowRoutes } from '@features/workflows/routes';
import { buildWarehouseRoutes } from '@features/warehouse/routes';
import { integrationProfileRoutes } from '@features/integration-profiles/routes';
import type { ETLServiceMediator } from '@src/bootstrap';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { IAuthorizationService } from '@intterra/authz';

export async function buildServer(opts: {
  config: ServiceConfig;
  mediator: ETLServiceMediator;
  authorizationService: IAuthorizationService;
}): Promise<FastifyInstance> {
  const { config, mediator, authorizationService } = opts;

  const fastify = Fastify({
    logger: {
      level: config.server.nodeEnv === 'production' ? 'info' : 'debug',
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Set custom error handler
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS
  await fastify.register(cors, {
    origin: true,
    credentials: true,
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
  await fastify.register(workflowRoutes, { mediator, prefix: '/workflows' });
  await fastify.register(buildWarehouseRoutes, { mediator, prefix: '/warehouse' });
  await fastify.register(integrationProfileRoutes, { mediator, prefix: '/integration-profiles' });

  await fastify.ready();
  return fastify;
}
