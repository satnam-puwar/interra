// Import necessary modules and types
import type { TokenPayload } from '@domain/interfaces';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { UnauthorizedError } from '@intterra/errors';
import { type AppTokenPayload, DEFAULT_UUID, errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import intterraOpenApi from '@intterra/http/openapi';
import { UUID } from '@intterra/shared-domain/value-objects';
import { type PublicUsersAPIDIContainer } from '@src/di';
import { type ServiceConfig } from 'config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';
import androidAssetLinksRoutes from './routes/android-assetlinks';
import appleAppSiteAssociationRoutes from './routes/apple-app-site-association';
import authRoutes from './routes/auth';
import externalAuthRoutes from './routes/external-auth';
import healthRoutes from './routes/health';
import locationRoutes from './routes/location';
import policiesRoutes from './routes/policies';
import userRoutes from './routes/user';
import notificationRoutes from './routes/notification-settings';
import locationUpdateRoute from './routes/location-update.route';
import { validateToken } from './validate-token';

export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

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
  {
    config,
    diContainer,
  }: {
    config: ServiceConfig;
    diContainer: PublicUsersAPIDIContainer;
  },
): Promise<void> {
  fastify.setErrorHandler(errorHandlerPlugin);

  if (config.cors.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: config.cors.allowedOrigins,
      credentials: true,
    });
  }

  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: FastifyRequest) => {
      // Build a list of ignored route prefixes
      const ignoredPrefixes = ['/health', '/favicon.ico', '/robots.txt', '/.well-known'];

      // ignore swagger if enabled
      const swaggerUIEnabled: boolean = config.openApi.ui?.swaggerUI?.enabled ?? true;
      if (swaggerUIEnabled) {
        const prefix = config.openApi.ui?.swaggerUI?.routePrefix ?? '/docs';
        ignoredPrefixes.push(prefix);
      }

      // ignore scalar if enabled
      const scalarEnabled: boolean = config.openApi.ui?.scalar?.enabled ?? true;
      if (scalarEnabled) {
        const prefix = config.openApi.ui?.scalar?.routePrefix ?? '/api-reference';
        ignoredPrefixes.push(prefix);
      }

      // Ignore authn for health checks
      return ignoredPrefixes.some(prefix => request.url.startsWith(prefix));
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
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: PublicUsersAPIDIContainer;
}): Promise<FastifyInstance> {
  const { config, diContainer } = opts;
  const fastify = await createOpenApiServer({ config });

  decorateWithContainer(fastify, diContainer);

  await registerPublicUserPlugins(fastify, { config, diContainer });
  await registerPublicUserRoutes(fastify, config);

  await fastify.ready();

  return fastify;
}
