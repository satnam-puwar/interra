import { buildAlwaysTrueAuthorizationService } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { errorHandlerPlugin, fastifyAuthn, fastifyAuthz } from '@intterra/http';
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';

/** Build fastify test server with plugins relevant to testing */
export function buildFastifyTestServer(): FastifyInstance {
  const fastify = Fastify();
  fastify.setErrorHandler(errorHandlerPlugin);
  fastify.setNotFoundHandler((_request, _reply) => {
    throw new NotFoundError('Route not found');
  });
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
  });

  // Register authorization middleware with minimal mock service
  fastify.register(fastifyAuthz, {
    authorizationService: buildAlwaysTrueAuthorizationService(),
  });
  return fastify;
}
