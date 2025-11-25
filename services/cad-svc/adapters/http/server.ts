import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import intterraOpenApi from '@intterra/http/openapi';
import type { CadServiceDIContainer, CadServiceMediator } from '@src/bootstrap';
import { healthRoutes } from '@src/features/health/routes';
import { stationsRoutes } from '@src/features/stations/routes';
import type { ServiceConfig } from '@src/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';

export interface CadRouteRegistrationOptions {
  mediator: CadServiceMediator;
}

export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

  return fastify;
}

export async function registerCadRoutes(
  fastify: FastifyInstance,
  { mediator }: CadRouteRegistrationOptions,
): Promise<void> {
  await fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
  });

  // Register stations routes
  fastify.register(stationsRoutes, {
    mediator,
    prefix: '/stations',
  });
}

async function registerCadPlugins(
  fastify: FastifyInstance,
  {
    config,
    diContainer,
  }: {
    config: ServiceConfig;
    diContainer: CadServiceDIContainer;
  },
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  if (config.cors.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: config.cors.allowedOrigins,
      credentials: true,
    });
  }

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

      // Ignore authn for health checks
      return ignoredPrefixes.some(prefix => request.url.startsWith(prefix));
    },
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });
}

// Function to build and configure the Fastify server
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: CadServiceDIContainer;
  mediator: CadServiceMediator;
}): Promise<FastifyInstance> {
  const fastify = await createOpenApiServer({ config: opts.config });

  await registerCadPlugins(fastify, {
    config: opts.config,
    diContainer: opts.diContainer,
  });

  await registerCadRoutes(fastify, { mediator: opts.mediator });

  fastify.addHook('onClose', async () => {
    await opts.diContainer.dbService?.close();
  });

  await fastify.ready();

  return fastify;
}
