/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import intterraOpenApi from '@intterra/http/openapi';
import { type ServiceConfig } from 'config/environment';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import type { EventLogServiceDIContainer } from '../../di';
import { registerEventLogRoutes } from './routes';
import { healthRoutes } from './routes/health.route';

export interface EventLogRouteRegistrationOptions {
  container: EventLogServiceDIContainer;
}

export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: {
      level: config.logging.logLevel,
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

  return fastify;
}

export async function registerEventLogHttpRoutes(
  fastify: FastifyInstance,
  { container }: EventLogRouteRegistrationOptions,
): Promise<void> {
  await fastify.register(healthRoutes, {
    databaseService: container.databaseService,
    ...(container.serviceBusConsumer != null && { serviceBusConsumer: container.serviceBusConsumer }),
  });

  await registerEventLogRoutes(fastify, {
    retentionPolicyService: container.retentionPolicyService,
    piiAccessLogService: container.piiAccessLogService,
    piiClassificationService: container.piiClassificationService,
    eventTypeService: container.eventTypeService,
    eventService: container.eventService,
  });
}

async function registerEventLogPlugins(
  fastify: FastifyInstance,
  { config, container }: { config: ServiceConfig; container: EventLogServiceDIContainer },
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  const corsOrigins = config.cors.allowedOrigins ?? [];
  if (corsOrigins.length > 0) {
    fastify.log.info(`CORS origins configured: ${corsOrigins.join(', ')}`);
    await fastify.register(import('@fastify/cors'), {
      origin: corsOrigins,
      credentials: true,
    });
  } else {
    fastify.log.info('No CORS origins configured - CORS middleware not registered');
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
    authorizationService: container.authorizationService,
  });
}

// Function to build and configure the Fastify server
export async function buildServer({
  config,
  container,
}: {
  config: ServiceConfig;
  container: EventLogServiceDIContainer;
}): Promise<FastifyInstance> {
  const fastify = await createOpenApiServer({ config });

  await registerEventLogPlugins(fastify, { config, container });
  await registerEventLogHttpRoutes(fastify, { container });

  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
