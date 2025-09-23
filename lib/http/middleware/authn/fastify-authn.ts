import { ConfigurationError, UnauthorizedError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import jwt, { type Algorithm } from 'jsonwebtoken';
import type {
  AppTokenPayload,
  AppTokenPayloadDTO,
  FastifyAuthnPluginOptions,
} from './fastify-authn.types';

/**
 * Retrieves the authenticated user's token payload from the Fastify request.
 *
 * @param request - The Fastify request object containing the user payload.
 * @returns The authenticated user's `AppTokenPayload`.
 * @throws {UnauthorizedError} If the user is not authenticated or the payload is missing.
 */
export function getAuthenticatedUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new UnauthorizedError('User not authenticated');
  }
  return request.userPayload;
}

/**
 * Creates an `AppTokenPayload` from the provided DTO.
 *
 * @param payload - The AppTokenPayloadDTO to convert.
 * @returns The converted AppTokenPayload.
 * @throws {UnauthorizedError} If the payload is missing required fields.
 */
function createAppTokenFromDTO(payload: AppTokenPayloadDTO): AppTokenPayload {
  // Strict checks (defense in depth; validateToken can be overridden)
  if (
    typeof payload.sessionId !== 'string' ||
    payload.sessionId.trim() === '' ||
    typeof payload.externalAuthUserId !== 'string' ||
    payload.externalAuthUserId.trim() === '' ||
    typeof payload.userId !== 'string' ||
    payload.userId.trim() === '' ||
    typeof payload.tenantId !== 'string' ||
    payload.tenantId.trim() === ''
  ) {
    throw new UnauthorizedError('Invalid token payload');
  }

  try {
    return {
      userId: new UUID(payload.userId),
      tenantId: new UUID(payload.tenantId),
      sessionId: payload.sessionId,
      email: payload.email,
      externalAuthUserId: payload.externalAuthUserId,
      iat: payload.iat,
      roles: Array.isArray(payload.roles) ? payload.roles : [],
    };
  } catch {
    // Avoid propagating internal error types/messages (e.g., BadValueError)
    throw new UnauthorizedError('Invalid token payload');
  }
}

/**
 * Fastify authentication middleware plugin for validating JWT Bearer tokens.
 *
 * Registers a Fastify lifecycle hook (default: "onRequest") to enforce authentication.
 * The middleware checks for an Authorization header with a Bearer token, verifies the JWT
 * using the configured `jwtSecret`, and attaches the decoded payload to `request.userPayload`.
 *
 * Plugin Options:
 * - `hook`: Fastify lifecycle hook to use for authentication (default: "onRequest").
 * - `ignoreRoute`: Optional function to skip authentication for specific requests.
 *
 * Throws:
 * - `ConfigurationError` if `jwtSecret` is missing.
 * - `UnauthorizedError` if the Authorization header is missing, malformed, or the token is invalid/expired.
 *
 * To allow anonymous access to specific endpoints, set `config.auth.allowAnonymous = true` in the route options:
 *
 * @example
 * fastify.route({
 *   method: "GET",
 *   url: "/public",
 *   handler: async (request, reply) => {
 *     reply.send({ message: "This endpoint allows anonymous access." });
 *   },
 *   config: {
 *     auth: {
 *       allowAnonymous: true
 *     }
 *   }
 * });
 *
 * @param fastify - Fastify instance.
 * @param opts - Plugin options.
 * @param done - Callback to signal plugin registration completion.
 */

/*
 * Generic plugin allowing custom raw token payload type via options.
 * We keep the runtime implementation generic by using an internal RawPayload type.
 */
type RawPayload = unknown;

const plugin: FastifyPluginAsync<FastifyAuthnPluginOptions<RawPayload>> = async (fastify, opts) => {
  const jwtSecret: string | undefined =
    opts?.jwtSecret ?? process.env.JWT_SECRET ?? process.env['JWT-SECRET'];
  if (jwtSecret === undefined || jwtSecret === '') {
    // Log error and stop registration
    fastify.log.error(
      'JWT_SECRET must be set in environment variables or provided as plugin option',
    );
    throw new ConfigurationError('JWT_SECRET must be set');
  }

  const {
    hook = 'onRequest',
    ignoreRoute = (_: FastifyRequest): boolean => false,
    // Default to HS256; allow override
    algorithms = ['HS256'] as Algorithm[],
    validateToken = (_request: FastifyRequest, token: string, payload: unknown): boolean => {
      const p = payload as Partial<AppTokenPayloadDTO> | undefined;
      return (
        typeof token === 'string' &&
        token.trim() !== '' &&
        typeof p?.sessionId === 'string' &&
        p.sessionId.trim() !== '' &&
        typeof p?.externalAuthUserId === 'string' &&
        p.externalAuthUserId.trim() !== '' &&
        typeof p?.userId === 'string' &&
        p.userId.trim() !== '' &&
        typeof p?.tenantId === 'string' &&
        p.tenantId.trim() !== ''
      );
    },
    mapPayload = (raw: unknown): AppTokenPayload =>
      createAppTokenFromDTO(raw as AppTokenPayloadDTO),
  } = opts;

  async function checkAuthentication(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    // opt-out of processing if this route is ignored
    if ((await ignoreRoute?.(request)) === true) {
      return;
    }

    // If routeOptions
    const { routeOptions } = request;
    if (typeof routeOptions?.url === 'undefined') {
      return;
    }

    const url = request.routeOptions?.url;
    if (url == null || url == undefined) {
      // Route not found
      return;
    }

    const authHeader = request.headers.authorization;
    const skipAuth: boolean = request.routeOptions?.config?.auth?.allowAnonymous ?? false;
    if (authHeader == null && !skipAuth) {
      throw new UnauthorizedError('Authorization header is missing');
    }

    // Robust Bearer token parsing (case-insensitive, whitespace-tolerant)
    const bearerMatch = authHeader?.trim().match(/^Bearer\s+(.+)$/i);
    if (!skipAuth && (!bearerMatch || bearerMatch[1]?.trim() === '')) {
      throw new UnauthorizedError(
        'Authorization header must start with Bearer and include a token',
      );
    }

    // if the bearer token is present, try to parse it even if the skipAuth is enabled
    if (bearerMatch) {
      // Raw payload is generic (unknown at runtime) but defaults to AppTokenPayloadDTO
      let payload: unknown | undefined;
      let token: string | undefined;
      try {
        token = bearerMatch[1].trim();
        // Forcing type safety because we check for undefined above
        payload = jwt.verify(token, jwtSecret as string, {
          algorithms: [...algorithms],
        }) as unknown;
      } catch (error) {
        // if the route has opt-ed out of authentication, do not throw errors
        // since the extraction of the userPayload is optional and informational only
        if (!skipAuth) {
          if (error instanceof jwt.TokenExpiredError) {
            throw new UnauthorizedError('Access token has expired');
          }

          if (error instanceof jwt.JsonWebTokenError) {
            throw new UnauthorizedError('Invalid access token');
          }

          request.log.error({ err: error }, 'JWT verification error');
          throw new UnauthorizedError('Authentication failed');
        }
      }

      // If any of these values are missing, we can't proceed unless skipAuth is true
      if (
        !skipAuth &&
        (payload === undefined || payload === null || token === undefined || token === null)
      ) {
        throw new UnauthorizedError('Missing token or payload');
      }

      if (payload !== undefined && payload !== null && token !== undefined && token !== null) {
        // validateToken expects the raw payload type; we pass through as-is
        if (!(await validateToken(request, token, payload))) {
          throw new UnauthorizedError('Invalid token payload');
        }

        try {
          // map raw payload to canonical AppTokenPayload
          const userPayload: AppTokenPayload = mapPayload(payload);
          request.userPayload = userPayload;
        } catch (err) {
          request.log.error({ err }, 'Token payload mapping failed');
          throw new UnauthorizedError('Invalid token payload');
        }
      }
    }
  }

  // Decorate request with userPayload if not already present
  if (!fastify.hasRequestDecorator('userPayload')) {
    fastify.decorateRequest('userPayload', undefined);
  }

  // register the hook
  fastify.addHook(hook, checkAuthentication);

  return Promise.resolve();
};

export default fp(plugin, {
  name: 'fastify-authn',
});
