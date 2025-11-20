/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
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

  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Event Log API',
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
          url: 'https://{environment}.horizon.intterra.io/event-log',
          description: 'Horizon Platform API',
          variables: {
            environment: {
              default: 'api',
              enum: ['api', 'api.dev'],
              description: 'Environment',
            },
          },
        },
        ...(config.server.nodeEnv !== 'production'
          ? [
              {
                url: `http://localhost:${config.server.port}`,
                description: 'Local development',
              },
            ]
          : []),
      ],
    },
  });

  if (config.server.nodeEnv !== 'production') {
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
    ignoreRoute: (request: FastifyRequest) => request.url.startsWith('/docs') || request.url.startsWith('/health'),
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
