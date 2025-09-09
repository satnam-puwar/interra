import type { TokenPayload } from '@domain/interfaces';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { buildAlwaysTrueAuthorizationService } from '@intterra/authz';
import { UnauthorizedError } from '@intterra/errors';
import {
  type AppTokenPayload,
  DEFAULT_UUID,
  errorHandlerPlugin,
  fastifyAuthn,
  fastifyAuthz,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { PublicUsersAPIDIContainer } from 'di';
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';

/** Build fastify test server with plugins relevant to testing */
export function buildFastifyTestServer(): FastifyInstance {
  const fastify = Fastify({
    logger: false, // Disable logging in tests
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register error handler
  fastify.setErrorHandler(errorHandlerPlugin);

  return fastify;
}

/**
 * Builds and returns a Fastify test server instance with authentication and authorization middleware configured.
 *
 * - Registers authentication middleware (`fastifyAuthn`) with:
 *   - `ignoreRoute`: Ignores authentication for documentation, favicon, and robots.txt routes.
 *   - `validateToken`: Dummy implementation that always returns `true` for tests.
 *   - `mapPayload`: Maps the raw token payload to an `AppTokenPayload` object, throwing an `UnauthorizedError` if the payload is invalid.
 * - Registers authorization middleware (`fastifyAuthz`) with a mock service that always authorizes requests.
 *
 * @returns {FastifyInstance} A Fastify instance configured for testing with mocked authentication and authorization.
 */
export function buildFastifyWithAuth(): FastifyInstance {
  const fastify = buildFastifyTestServer();

  // Register authentication middleware (mirror production ignoreRoute logic)
  // Use dummy validateToken and mapPayload for tests
  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: { url: string }) => {
      return (
        request.url.startsWith('/docs') ||
        request.url.startsWith('/favicon.ico') ||
        request.url.startsWith('/robots.txt')
      );
    },
    validateToken: () => true,
    mapPayload: (raw: unknown) => {
      const payload = raw as Partial<TokenPayload> | undefined;
      if (payload == null) {
        throw new UnauthorizedError('Invalid token payload');
      }

      return {
        userId: new UUID(payload.userId),
        tenantId: DEFAULT_UUID,
        sessionId: 'test-session',
        email: payload.email ?? undefined,
        externalAuthUserId: 'e2e-test',
        iat: Math.floor(Date.now() / 1000),
        roles: [],
      } as AppTokenPayload;
    },
  });

  // Register authorization middleware with minimal mock service
  fastify.register(fastifyAuthz, {
    authorizationService: buildAlwaysTrueAuthorizationService(),
  });
  return fastify;
}

/** Build fastify server with mocked DI container */
export function buildFastifyWithMockDI(
  mockContainer: Partial<PublicUsersAPIDIContainer>,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  // Mock DI container
  fastify.decorate('diContainer', mockContainer as PublicUsersAPIDIContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => mockContainer as PublicUsersAPIDIContainer,
  });

  return fastify;
}
