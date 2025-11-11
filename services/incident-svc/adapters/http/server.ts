/* v8 ignore start */
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ConfigurationError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createIncidentServiceContainer } from '../../di';
import agencyRoutes from './routes/agency.route';
import causeOfFireRoutes from './routes/cause-of-fire.route';
import commandTeamRoutes from './routes/command-team.route';
import countyRoutes from './routes/county.route';
import healthRoutes from './routes/health.route';
import incidentStatusRoutes from './routes/incident-status.route';
import incidentTypeRoutes from './routes/incident-type.route';
import incidentRoutes from './routes/incidents.route';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  if (process.env.JWT_SECRET === undefined || process.env.JWT_SECRET === '')
    throw new ConfigurationError('JWT_SECRET must be set');
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true, // Enable logging for debugging and monitoring
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI with Bearer authentication
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Incident API',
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

  // Create dependency injection container
  const diContainer = await createIncidentServiceContainer();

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
    // Skip auth for docs routes
    ignoreRoute: (request: FastifyRequest) => {
      return request.url.startsWith('/docs');
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  // register application routes
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(agencyRoutes, { prefix: '/agencies' });
  fastify.register(causeOfFireRoutes, { prefix: '/cause-of-fires' });
  fastify.register(commandTeamRoutes, { prefix: '/command-teams' });
  fastify.register(incidentStatusRoutes, { prefix: '/incident-status' });
  fastify.register(countyRoutes, { prefix: '/counties' });
  fastify.register(incidentTypeRoutes, { prefix: '/incident-types' });
  fastify.register(incidentRoutes, { prefix: '/incidents' });

  // cleanup and resources on close
  fastify.addHook('onClose', async () => {
    await diContainer.eventPublisher?.close();
  });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
