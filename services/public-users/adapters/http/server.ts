// Import necessary modules and types
import type { TokenPayload } from '@domain/interfaces';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { UnauthorizedError } from '@intterra/errors';
import { type AppTokenPayload, DEFAULT_UUID, errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getConfigFromEnvironment } from 'config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createPublicUsersAPIContainer } from '../../di';
import androidAssetLinksRoutes from './routes/android-assetlinks';
import appleAppSiteAssociationRoutes from './routes/apple-app-site-association';
import authRoutes from './routes/auth';
import externalAuthRoutes from './routes/external-auth';
import healthRoutes from './routes/health';
import locationRoutes from './routes/location';
import locationUpdateRoute from './routes/location-update.route';
import notificationRoutes from './routes/notification-settings';
import policiesRoutes from './routes/policies';
import userRoutes from './routes/user';
import { validateToken } from './validate-token';

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  // Create Fastify instance with TypeBox for schema validation
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI with Bearer authentication
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Public Users API',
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

  // Create dependency injection container with logger
  const diContainer = await createPublicUsersAPIContainer(fastify.log);

  // Decorate Fastify instance with DI container (makes it available globally)
  fastify.decorate('diContainer', {
    getter: () => diContainer,
  });

  // Decorate request with DI container (makes it available per request)
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });

  // Set custom error handler plugin for handling errors
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register CORS plugin to handle cross-origin requests
  await fastify.register(import('@fastify/cors'), {
    origin: ((): true | string[] => {
      const raw = process.env.ALLOWED_ORIGINS;
      if (raw == null || raw.trim() === '') return ['http://localhost:3000'];
      const list = raw
        .split(',')
        .map(o => o.trim())
        .filter(Boolean);
      // Dev convenience: ALLOWED_ORIGINS="*" (or "true") => reflect request origin
      if (list.length === 1 && (list[0] === '*' || list[0].toLowerCase() === 'true')) return true;
      return list;
    })(),
    credentials: true,
  });

  // Apply authentication middleware
  fastify.register(fastifyAuthn, {
    // Skip auth for docs routes and static assets
    ignoreRoute: (request: FastifyRequest) => {
      return (
        request.url.startsWith('/docs') ||
        request.url.startsWith('/favicon.ico') ||
        request.url.startsWith('/robots.txt') ||
        request.url.startsWith('/.well-known')
      );
    },
    validateToken: validateToken,
    mapPayload: (raw: unknown) => {
      const payload = raw as Partial<TokenPayload> | undefined;
      if (payload == null) {
        throw new UnauthorizedError('Invalid token payload');
      }

      return {
        userId: new UUID(payload.userId),
        tenantId: DEFAULT_UUID,
        sessionId: new UUID(),
        email: payload.email ?? undefined,
        roles: [],
      } as unknown as AppTokenPayload;
    },
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  const config = getConfigFromEnvironment();

  // Register authentication routes with the '/auth' prefix
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(authRoutes, { prefix: '/auth' });
  fastify.register(externalAuthRoutes, { prefix: '/auth' });
  fastify.register(userRoutes, { prefix: '/user' });
  fastify.register(policiesRoutes, { prefix: '/policies' });
  fastify.register(locationRoutes, { prefix: '/user' });
  fastify.register(notificationRoutes, { prefix: '/user' });
  fastify.register(locationUpdateRoute, { prefix: '/user' });
  fastify.register(appleAppSiteAssociationRoutes, { config: config.appleAppSiteAssociation });
  fastify.register(androidAssetLinksRoutes, { config: config.androidAssetLinks });

  // Ensure the server is fully ready before returning
  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
