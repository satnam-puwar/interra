import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { CadServiceDIContainer, CadServiceMediator } from '@src/bootstrap';
import { healthRoutes } from '@src/features/health/routes';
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

  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Cad Service API',
        version: '1.0.0',
        description: 'Cad service for the Horizon Platform',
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
          url: 'https://{environment}.horizon.intterra.io/cad',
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

export async function registerCadRoutes(
  fastify: FastifyInstance,
  { mediator }: CadRouteRegistrationOptions,
): Promise<void> {
  await fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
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
    ignoreRoute: (request: FastifyRequest) => request.url.startsWith('/docs') || request.url.startsWith('/health'),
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
