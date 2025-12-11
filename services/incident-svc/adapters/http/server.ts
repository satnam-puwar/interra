/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import intterraOpenApi from '@intterra/http/openapi';
import type { ServiceConfig } from 'config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { type IncidentServiceDIContainer } from '../../di';
import agencyRoutes from './routes/agency.route';
import causeOfFireRoutes from './routes/cause-of-fire.route';
import commandTeamRoutes from './routes/command-team.route';
import countyRoutes from './routes/county.route';
import healthRoutes from './routes/health.route';
import incidentStatusRoutes from './routes/incident-status.route';
import incidentTypeRoutes from './routes/incident-type.route';
import incidentRoutes from './routes/incidents.route';

export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

  return fastify;
}

export function decorateWithContainer(fastify: FastifyInstance, diContainer: IncidentServiceDIContainer): void {
  fastify.decorate('diContainer', {
    getter: () => diContainer,
  });

  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });
}

export async function registerIncidentRoutes(fastify: FastifyInstance): Promise<void> {
  await fastify.register(healthRoutes, { prefix: '/health' });
  await fastify.register(agencyRoutes, { prefix: '/agencies' });
  await fastify.register(causeOfFireRoutes, { prefix: '/cause-of-fires' });
  await fastify.register(commandTeamRoutes, { prefix: '/command-teams' });
  await fastify.register(incidentStatusRoutes, { prefix: '/incident-status' });
  await fastify.register(countyRoutes, { prefix: '/counties' });
  await fastify.register(incidentTypeRoutes, { prefix: '/incident-types' });
  await fastify.register(incidentRoutes, { prefix: '/incidents' });
}

async function registerIncidentPlugins(
  fastify: FastifyInstance,
  {
    config,
    diContainer,
  }: {
    config: ServiceConfig;
    diContainer: IncidentServiceDIContainer;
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
  diContainer: IncidentServiceDIContainer;
}): Promise<FastifyInstance> {
  const { config, diContainer } = opts;

  const fastify = await createOpenApiServer({ config });

  decorateWithContainer(fastify, diContainer);

  await registerIncidentPlugins(fastify, { config, diContainer });
  await registerIncidentRoutes(fastify);

  await fastify.ready();

  return fastify;
}
