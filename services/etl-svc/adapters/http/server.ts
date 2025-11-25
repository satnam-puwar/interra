import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { ServiceConfig } from '@src/config';
import { healthRoutes } from '@features/health/routes';
import { integrationProfileRoutes } from '@features/integration-profiles/routes';
import { errorHandlerPlugin } from '@intterra/http';
import intterraOpenApi from '@intterra/http/openapi';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { IAuthorizationService } from '@intterra/authz';
import type { ETLServiceMediator } from '@src/bootstrap';

/**
 * Create the base Fastify instance with Swagger configured. This instance is safe to use for
 * generating OpenAPI specs because no infrastructure plugins are registered yet.
 */
export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

  return fastify;
}

async function registerETLPlugins(
  fastify: FastifyInstance,
  {
    config,
    authorizationService,
  }: {
    config: ServiceConfig;
    authorizationService: IAuthorizationService;
  },
): Promise<void> {
  // Set custom error handler
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS
  await fastify.register(cors, {
    origin: (origin: string | undefined, callback: (err: Error | null, allow: boolean) => void) => {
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
    ignoreRoute: (request: FastifyRequest) => {
      // Build a list of ignored route prefixes
      const ignoredPrefixes = ['/health'];

      // ignore swagger if enabled
      const swaggerUIEnabled: boolean = config.openApi.ui?.swaggerUI?.enabled ?? true;
      if (swaggerUIEnabled) {
        const prefix = config.openApi.ui?.swaggerUI?.routePrefix ?? '/docs';
        ignoredPrefixes.push(prefix);
      }

      // ignore scalar if enabled
      const scalarEnabled: boolean = config.openApi.ui?.scalar?.enabled ?? true;
      if (scalarEnabled) {
        const prefix = config.openApi.ui?.scalar?.routePrefix ?? '/api-reference';
        ignoredPrefixes.push(prefix);
      }

      // Ignore authn for health checks and swagger/scalar UIs
      return ignoredPrefixes.some(prefix => request.url.startsWith(prefix));
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService,
  });
}

export async function buildServer(opts: {
  config: ServiceConfig;
  authorizationService: IAuthorizationService;
  mediator: ETLServiceMediator;
}): Promise<FastifyInstance> {
  const { config, authorizationService, mediator } = opts;

  const fastify = await createOpenApiServer({ config });

  await registerETLPlugins(fastify, {
    config,
    authorizationService,
  });

  // Register routes
  await fastify.register(healthRoutes, { mediator, prefix: '/health' });
  await fastify.register(integrationProfileRoutes, { mediator, prefix: '/integration-profiles' });

  await fastify.ready();
  return fastify;
}
