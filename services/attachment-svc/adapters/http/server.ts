/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createAttachmentServiceContainer } from '../../di';
import healthRoutes from './routes/health.route';
import { attachmentRoutes } from './routes/attachment.route';
import { attachmentLinkRoutes } from './routes/attachment-link.route';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (jwtSecret == null) {
    throw new ConfigurationError('JWT_SECRET must be set');
  }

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

  if (process.env.NODE_ENV !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'none',
        deepLinking: false,
      },
    });
  }

  // Register multipart for file uploads
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fileSize: parseInt(process.env.MAX_FILE_SIZE || '104857600', 10), // Default 100MB
      files: 1, // One file at a time
    },
  });

  // Create dependency injection container
  const diContainer = await createAttachmentServiceContainer();

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  const rawOrigins = process.env.ALLOWED_ORIGINS ?? '';
  const corsOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  
  if (corsOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    // For development, allow all origins
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: corsOrigins,
      credentials: true,
    });
  }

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

  // Register application routes - pass services as parameters
  fastify.register(healthRoutes);
  
  // Register attachment routes using route options array pattern
  const attachmentRoutesList = attachmentRoutes(fastify, diContainer.attachmentService);
  for (const route of attachmentRoutesList) {
    fastify.route({ ...route, url: `/attachments${route.url}` });
  }

  // Register attachment link routes using route options array pattern
  const attachmentLinkRoutesList = attachmentLinkRoutes(fastify, diContainer.attachmentLinkService);
  for (const route of attachmentLinkRoutesList) {
    fastify.route(route);
  }

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
