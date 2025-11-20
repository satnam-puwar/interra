// Import necessary modules and types
import type { TokenPayload } from '@domain/interfaces';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { UnauthorizedError } from '@intterra/errors';
import { type AppTokenPayload, DEFAULT_UUID, errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getConfigFromEnvironment, type ServiceConfig } from 'config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import { createPublicUsersAPIContainer, type PublicUsersAPIDIContainer } from '../../di';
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

export async function createOpenApiServer(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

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
      servers: [
        {
          url: 'https://{environment}.public.intterra.io/users',
          description: 'Horizon Platform API',
          variables: {
            environment: {
              default: 'api',
              enum: ['api', 'api.dev'],
              description: 'Environment',
            },
          },
        },
        ...(process.env.NODE_ENV !== 'production'
          ? [
              {
                url: `http://localhost:${process.env.PORT ?? 3000}`,
                description: 'Local development',
              },
            ]
          : []),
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

export function decorateWithContainer(fastify: FastifyInstance, diContainer: PublicUsersAPIDIContainer): void {
  fastify.decorate('diContainer', {
    getter: () => diContainer,
  });

  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });
}

export async function registerPublicUserRoutes(fastify: FastifyInstance, config: ServiceConfig): Promise<void> {
  await fastify.register(healthRoutes, { prefix: '/health' });
  await fastify.register(authRoutes, { prefix: '/auth' });
  await fastify.register(externalAuthRoutes, { prefix: '/auth' });
  await fastify.register(userRoutes, { prefix: '/user' });
  await fastify.register(policiesRoutes, { prefix: '/policies' });
  await fastify.register(locationRoutes, { prefix: '/user' });
  await fastify.register(notificationRoutes, { prefix: '/user' });
  await fastify.register(locationUpdateRoute, { prefix: '/user' });
  await fastify.register(appleAppSiteAssociationRoutes, { config: config.appleAppSiteAssociation });
  await fastify.register(androidAssetLinksRoutes, { config: config.androidAssetLinks });
}

async function registerPublicUserPlugins(
  fastify: FastifyInstance,
  diContainer: PublicUsersAPIDIContainer,
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  await fastify.register(import('@fastify/cors'), {
    origin: ((): true | string[] => {
      const raw = process.env.ALLOWED_ORIGINS;
      if (raw == null || raw.trim() === '') return ['http://localhost:3000'];
      const list = raw
        .split(',')
        .map(o => o.trim())
        .filter(Boolean);
      if (list.length === 1 && (list[0] === '*' || list[0].toLowerCase() === 'true')) return true;
      return list;
    })(),
    credentials: true,
  });

  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: FastifyRequest) => {
      return (
        request.url.startsWith('/docs') ||
        request.url.startsWith('/favicon.ico') ||
        request.url.startsWith('/robots.txt') ||
        request.url.startsWith('/.well-known')
      );
    },
    validateToken,
    mapPayload: mapTokenPayload,
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });
}

function mapTokenPayload(raw: unknown): AppTokenPayload {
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
}

// Function to build and configure the Fastify server
export async function buildServer(): Promise<FastifyInstance> {
  const fastify = await createOpenApiServer();

  const diContainer = await createPublicUsersAPIContainer(fastify.log);
  decorateWithContainer(fastify, diContainer);

  await registerPublicUserPlugins(fastify, diContainer);
  const config = getConfigFromEnvironment();
  await registerPublicUserRoutes(fastify, config);

  await fastify.ready();

  return fastify; // Return the configured Fastify instance
}
