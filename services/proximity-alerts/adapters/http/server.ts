import Fastify, { type FastifyInstance } from 'fastify';
import { errorHandlerPlugin } from '@intterra/http/plugins';
import { fastifyAuthn } from '@intterra/http/middleware/authn';
import type { ProximityAlertsDIContainer } from '../../di';

// Import route modules
import healthRoutes from './routes/health.route';
import locationRoutes from './routes/location.route';
import incidentRoutes from './routes/incident.route';

// Function to build and configure the Fastify server
export async function buildServer(container: ProximityAlertsDIContainer): Promise<FastifyInstance> {
  // Create Fastify instance
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  });

  // Register Swagger and Swagger-UI
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Proximity Alerts API',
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

  // Create dependency injection container
  const diContainer = container;

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer, // Provides access to the DI container globally
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer, // Provides access to the DI container per request
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  const corsOrigins = process.env.ALLOWED_ORIGINS?.split(',') ?? [];
  if (corsOrigins.length > 0) {
    fastify.log.info('CORS origins configured:', corsOrigins);
    await fastify.register(import('@fastify/cors'), {
      origin: corsOrigins,
      credentials: true, // Enable credentials for CORS
    });
  } else {
    fastify.log.info('No CORS origins configured - CORS middleware not registered');
  }

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs routes
    ignoreRoute: (request) => {
      return request.url.startsWith('/docs');
    },
  });

  // Note: Authorization middleware can be added here if needed
  // fastify.register(fastifyAuthz, {
  //   authorizationService: diContainer.authorizationService,
  // });

  // Register application routes
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(locationRoutes, { prefix: '/locations' });
  fastify.register(incidentRoutes, { prefix: '/incidents' });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
