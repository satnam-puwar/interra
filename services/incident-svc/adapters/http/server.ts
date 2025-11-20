/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createIncidentServiceContainer, type IncidentServiceDIContainer } from '../../di';
import agencyRoutes from './routes/agency.route';
import causeOfFireRoutes from './routes/cause-of-fire.route';
import commandTeamRoutes from './routes/command-team.route';
import countyRoutes from './routes/county.route';
import healthRoutes from './routes/health.route';
import incidentStatusRoutes from './routes/incident-status.route';
import incidentTypeRoutes from './routes/incident-type.route';
import incidentRoutes from './routes/incidents.route';

export async function createOpenApiServer(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Incident API',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      security: [
        {
          bearerAuth: [],
        },
      ],
      servers: [
        {
          url: 'https://{environment}.horizon.intterra.io/incident',
          description: 'Horizon Platform API',
          variables: {
            environment: {
              default: 'api',
              enum: ['api', 'api.dev'],
              description: 'Environment',
            },
          },
        },
        ...(process.env.NODE_ENV !== 'production'
          ? [
              {
                url: `http://localhost:${process.env.PORT ?? 3000}`,
                description: 'Local development',
              },
            ]
          : []),
      ],
    },
  });

  if (process.env.NODE_ENV !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false,
        persistAuthorization: true,
        syntaxHighlight: {
          theme: 'monokai',
          activate: true,
        },
        tryItOutEnabled: true,
        defaultModelExpandDepth: 2,
        defaultModelRendering: 'example',
        defaultModelsExpandDepth: 0,
        showExtensions: true,
        showCommonExtensions: true,
      },
    });
  }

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
  diContainer: IncidentServiceDIContainer,
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  const corsOrigins = process.env.ALLOWED_ORIGINS?.split(',') ?? [];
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
    ignoreRoute: (request: FastifyRequest) => request.url.startsWith('/docs'),
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });
}

function ensureJwtSecret(): void {
  if (process.env.JWT_SECRET === undefined || process.env.JWT_SECRET === '') {
    throw new ConfigurationError('JWT_SECRET must be set');
  }
}

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  ensureJwtSecret();
  const fastify = await createOpenApiServer();

  const diContainer = await createIncidentServiceContainer();
  decorateWithContainer(fastify, diContainer);

  await registerIncidentPlugins(fastify, diContainer);
  await registerIncidentRoutes(fastify);

  fastify.addHook('onClose', async () => {
    await diContainer.eventPublisher?.close();
  });

  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
