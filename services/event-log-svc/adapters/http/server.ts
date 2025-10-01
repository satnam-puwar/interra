/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import type { EventLogServiceDIContainer } from '../../di';
import { healthRoutes } from './routes/health.route';
import { eventRoutes } from './routes/events.route';
import { eventTypeRoutes } from './routes/event-types.route';

// Function to build and configure the Fastify server
export async function buildServer(
  container?: EventLogServiceDIContainer,
): Promise<FastifyInstance> {
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (jwtSecret == null) {
    throw new ConfigurationError('JWT_SECRET must be set');
  }

  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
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

  if (process.env.NODE_ENV !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'none',
        deepLinking: false,
      },
    });
  }

  if (container) {
    // Decorate Fastify instance with DI container (makes it available globally)
    fastify.decorate('diContainer', {
      getter: () => container, // Provides access to the DI container globally
    });

    // Decorate request with DI container (makes it available per request)
    fastify.decorateRequest('diContainer', {
      getter: () => container, // Provides access to the DI container per request
    });
  }

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  const corsOrigins = process.env.ALLOWED_ORIGINS?.split(',') ?? [];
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

  if (container) {
    // Apply authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: container.authorizationService,
    });
  }

  // Register health routes (no DI required)
  await fastify.register(healthRoutes);

  if (container) {
    // Register main API routes with DI container
    await fastify.register(eventRoutes, {
      eventService: container.eventService,
      authClient: container.authorizationClient,
    });

    await fastify.register(eventTypeRoutes, {
      eventTypeService: container.eventTypeService,
      authClient: container.authorizationClient,
    });
  }

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
