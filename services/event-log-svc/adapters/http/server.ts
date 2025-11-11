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

// Function to build and configure the Fastify server
export async function buildServer({
  config,
  container,
}: {
  config: ServiceConfig;
  container: EventLogServiceDIContainer;
}): Promise<FastifyInstance> {
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: {
      level: config.logging.logLevel,
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI with Bearer authentication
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

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  const corsOrigins = config.cors.allowedOrigins ?? [];
  if (corsOrigins.length > 0) {
    fastify.log.info(`CORS origins configured: ${corsOrigins.join(', ')}`);
    await fastify.register(import('@fastify/cors'), {
      origin: corsOrigins,
      credentials: true, // Enable credentials for CORS
    });
  } else {
    fastify.log.info('No CORS origins configured - CORS middleware not registered');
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
    authorizationService: container.authorizationService,
  });

  // Register health routes
  await fastify.register(healthRoutes, {
    databaseService: container.databaseService,
    ...(container.serviceBusConsumer != null && { serviceBusConsumer: container.serviceBusConsumer }),
  });

  // Register application routes if DI container is provided
  await registerEventLogRoutes(fastify, {
    retentionPolicyService: container.retentionPolicyService,
    piiAccessLogService: container.piiAccessLogService,
    piiClassificationService: container.piiClassificationService,
    eventTypeService: container.eventTypeService,
    eventService: container.eventService,
  });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
