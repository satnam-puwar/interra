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
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import type { ServiceConfig } from '@src/config';

// Function to build and configure the Fastify server
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: AttachmentServiceDIContainer;
  mediator: AttachmentServiceMediator;
}): Promise<FastifyInstance> {
  const { config: env } = opts;

  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI with Bearer authentication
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
    },
  });

  if (env.server.nodeEnv !== 'production') {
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
        // control model display in the request/response examples
        defaultModelExpandDepth: 2,
        defaultModelRendering: 'example',
        // control the model display in the schema section
        defaultModelsExpandDepth: 0,
        showExtensions: true,
        showCommonExtensions: true,
      },
    });
  }

  // Register multipart for file uploads
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fileSize: env.fileUploads.maxFileSize,
      files: 1, // One file at a time
    },
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  if (env.cors.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    // For development, allow all origins
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: env.cors.allowedOrigins,
      credentials: true,
    });
  }

  const { diContainer, mediator } = opts;

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs and health routes
    ignoreRoute: (request: FastifyRequest) => {
      return request.url.startsWith('/docs') || request.url.startsWith('/health');
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  // Register event publishing plugin
  // This allows routes to declaratively publish events on request attempt, success, or failure
  await fastify.register(fastifyEvents, {
    publisher: diContainer.eventLogPublisher,
    serviceName: 'identity-svc',
    logPublishErrors: true,
    throwOnPublishError: false,
  });

  // Register health routes
  fastify.register(healthRoutes, {
    mediator,
    prefix: '/health',
  });

  // Register attachment link routes
  fastify.register(attachmentLinkRoutes, {
    mediator,
    prefix: '/attachments/:attachmentId/links',
  });

  // Register attachment routes
  fastify.register(buildAttachmentRoutes, {
    mediator,
    urlGenerator: diContainer.urlGenerator,
    prefix: '/attachments',
  });

  // Register entity routes
  fastify.register(entityRoutes, {
    mediator,
    urlGenerator: diContainer.urlGenerator,
    prefix: '/entities',
  });

  fastify.addHook('onClose', async () => {
    await diContainer.dbService?.close();
    await diContainer.eventLogPublisher?.close();
  });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
