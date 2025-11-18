/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { type ServiceConfig } from 'config/environment';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import type { EventLogServiceDIContainer, EventLogServiceMediator } from '../../bootstrap';
import { buildEventTypeRoutes } from '@features/event-types/routes';
import { buildEventRoutes } from '@features/events/routes';
import { buildRetentionPolicyRoutes } from '@features/retention-policies/routes';
import { buildHealthRoutes } from '@features/health/routes';
import { buildPIIManagementRoutes } from '../../features/pii-management/routes';
import { buildPIIAccessRoutes } from '@features/pii-access/routes';

// Function to build and configure the Fastify server
export async function buildServer({
  config,
  diContainer,
  mediator,
}: {
  config: ServiceConfig;
  diContainer: EventLogServiceDIContainer;
  mediator: EventLogServiceMediator;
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
    authorizationService: diContainer.authorizationService,
  });

  // Register new feature-based routes with mediator pattern
  await fastify.register(buildHealthRoutes, { mediator, prefix: '/api/v1/health' });
  await fastify.register(buildEventTypeRoutes, { mediator, prefix: '/api/v1/event-types' });
  await fastify.register(buildEventRoutes, { mediator, prefix: '/api/v1/events' });
  await fastify.register(buildRetentionPolicyRoutes, { mediator, prefix: '/api/v1/retention-policies' });
  await fastify.register(buildPIIManagementRoutes, { mediator, prefix: '/api/v1/pii' });
  await fastify.register(buildPIIAccessRoutes, { mediator, prefix: '/api/v1/pii/access' });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
