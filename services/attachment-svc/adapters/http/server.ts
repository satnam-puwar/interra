/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { attachmentLinkRoutes } from '@features/attachment-links';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { createAttachmentServiceContainer } from '@src/infrastructure/di';
import { buildAttachmentRoutes } from '@src/features/attachments';
import { entityRoutes } from '@src/features/entities/routes';
import { healthRoutes } from '@src/features/health/routes';
import { getEnvironment } from '@src/infrastructure/config/environment';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { buildAttachmentServiceUseCases as buildAttachmentServiceUseCases } from '@src/features';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  const env = getEnvironment();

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

  if (env.nodeEnv !== 'production') {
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
      fileSize: env.maxFileSize,
      files: 1, // One file at a time
    },
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  if (env.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    // For development, allow all origins
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: env.allowedOrigins,
      credentials: true,
    });
  }

  // Create dependency injection container
  const diContainer = await createAttachmentServiceContainer();
  const useCases = buildAttachmentServiceUseCases(diContainer);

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

  // Register health routes
  fastify.register(healthRoutes, {
    db: diContainer.db,
    storageClient: diContainer.storageClient,
    prefix: '/health',
  });

  // Register attachment link routes
  fastify.register(attachmentLinkRoutes, {
    useCases: useCases.attachmentLink,
    prefix: '/attachments/:attachmentId/links',
  });

  // Register attachment routes
  fastify.register(buildAttachmentRoutes, {
    useCases: useCases.attachment,
    urlGenerator: diContainer.urlGenerator,
    prefix: '/attachments',
  });

  // Register entity routes
  fastify.register(entityRoutes, {
    getEntityAttachments: useCases.entityUseCases.getEntityAttachments,
    urlGenerator: diContainer.urlGenerator,
    prefix: '/entities',
  });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  fastify.addHook('onClose', async () => {
    await diContainer.db.destroy();
  });

  // In main.ts startServer(), add signal handlers:
  process.on('SIGTERM', async () => {
    await fastify.close();
  });

  process.on('SIGINT', async () => {
    await fastify.close();
  });

  return fastify; // Return the configured Fastify instance
}
