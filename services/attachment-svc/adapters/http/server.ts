import type { IUrlGenerator } from '@domain/interfaces';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { attachmentLinkRoutes } from '@features/attachment-links';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import fastifyEvents from '@intterra/http/middleware/event-log/fastify-events';
import type { AttachmentServiceDIContainer, AttachmentServiceMediator } from '@src/bootstrap';
import { buildAttachmentRoutes } from '@src/features/attachments';
import { entityRoutes } from '@src/features/entities/routes';
import { healthRoutes } from '@src/features/health/routes';
import type { ServiceConfig } from '@src/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';

export interface AttachmentRouteRegistrationOptions {
  mediator: AttachmentServiceMediator;
  urlGenerator: IUrlGenerator;
}

/**
 * Create the base Fastify instance with Swagger configured. This instance is safe to use for
 * generating OpenAPI specs because no infrastructure plugins are registered yet.
 */
export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Attachment Service API',
        version: '1.0.0',
        description: 'Manages file attachments and metadata for the Horizon Platform',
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
          url: 'https://{environment}.horizon.intterra.io/attachments',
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

/** Register only the HTTP routes so they can be reused when exporting OpenAPI docs. */
export async function registerAttachmentRoutes(
  fastify: FastifyInstance,
  { mediator, urlGenerator }: AttachmentRouteRegistrationOptions,
): Promise<void> {
  await fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
  });

  await fastify.register(attachmentLinkRoutes, {
    mediator,
    prefix: '/attachments/:attachmentId/links',
  });

  await fastify.register(buildAttachmentRoutes, {
    mediator,
    urlGenerator,
    prefix: '/attachments',
  });

  await fastify.register(entityRoutes, {
    mediator,
    urlGenerator,
    prefix: '/entities',
  });
}

async function registerAttachmentPlugins(
  fastify: FastifyInstance,
  {
    config,
    diContainer,
  }: {
    config: ServiceConfig;
    diContainer: AttachmentServiceDIContainer;
  },
): Promise<void> {
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fileSize: config.fileUploads.maxFileSize,
      files: 1,
    },
  });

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

  await fastify.register(fastifyEvents, {
    publisher: diContainer.eventLogPublisher,
    serviceName: 'identity-svc',
    logPublishErrors: true,
    throwOnPublishError: false,
  });
}

// Function to build and configure the Fastify server
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: AttachmentServiceDIContainer;
  mediator: AttachmentServiceMediator;
}): Promise<FastifyInstance> {
  const fastify = await createOpenApiServer({ config: opts.config });

  await registerAttachmentPlugins(fastify, {
    config: opts.config,
    diContainer: opts.diContainer,
  });

  await registerAttachmentRoutes(fastify, {
    mediator: opts.mediator,
    urlGenerator: opts.diContainer.urlGenerator,
  });

  fastify.addHook('onClose', async () => {
    await opts.diContainer.dbService?.close();
    await opts.diContainer.eventLogPublisher?.close();
  });

  await fastify.ready();

  return fastify;
}
