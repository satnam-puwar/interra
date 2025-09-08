import type { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';
import type { IAuthConfig } from '../authz/fastify-authz.types';
import type { Algorithm } from 'jsonwebtoken';

export interface AppTokenPayloadDTO {
  userId: string;
  tenantId: string;
  sessionId: string;
  email?: string;
  externalAuthUserId: string;
  iat: number;
  roles: string[];
}

export interface AppTokenPayload {
  userId: UUID;
  tenantId: UUID;
  sessionId: string;
  email?: string | undefined;
  externalAuthUserId: string;
  iat: number;
  roles: string[];
}

/**
 * Options for configuring the Fastify authentication plugin.
 *
 * @template TPayload The expected shape of the decoded JWT payload. Defaults to `AppTokenPayloadDTO | unknown`.
 *
 * @property jwtSecret Optional JWT secret for testing or local override. If not provided, `process.env.JWT_SECRET` is used.
 * @property ignoreRoute Function to determine if the plugin should ignore a route. Receives the Fastify request and returns a boolean or a Promise resolving to a boolean.
 * @property hook Optional hook order position for the authentication logic. Defaults to `'onRequest'`. Can be `'onRequest'`, `'preParsing'`, `'preValidation'`, or `'preHandler'`.
 * @property validateToken Optional function to validate the decoded JWT token payload. Receives the request, token string, and decoded payload. Returns a boolean or a Promise resolving to a boolean.
 * @property algorithms Optional list of allowed JWT algorithms.
 * @property mapPayload Optional function to map a decoded raw token payload (`TPayload`) to the internal canonical `AppTokenPayload`. If this function throws, the request will be rejected with `UnauthorizedError` unless the route allows anonymous access. If not provided, a default mapper expecting the legacy `AppTokenPayloadDTO` shape will be used.
 */
export interface FastifyAuthnPluginOptions<TPayload = AppTokenPayloadDTO | unknown> {
  /**
   * Optional JWT secret for testing or local override. If not provided, process.env.JWT_SECRET is used.
   */
  jwtSecret?: string;
  /**
   * How to determine if this plugin should ignore a route
   */
  ignoreRoute?: (req: FastifyRequest) => boolean | Promise<boolean>;

  /**
   * Optional hook order position. Defaults to onRequest.
   */
  hook?: 'onRequest' | 'preParsing' | 'preValidation' | 'preHandler';

  /**
   * Optional function to validate the decoded JWT token payload.
   */
  validateToken?: (
    request: FastifyRequest,
    token: string,
    payload: TPayload,
  ) => boolean | Promise<boolean>;

  /**
   * Optional list of allowed JWT algorithms. If not provided, defaults to ['HS256'].
   */
  algorithms?: readonly Algorithm[];

  /**
   * Maps a decoded raw token payload (TPayload) to the internal canonical AppTokenPayload.
   * If this function throws, the request will be rejected with UnauthorizedError unless the route allows anonymous access.
   * If not provided, a default mapper expecting the legacy AppTokenPayloadDTO shape will be used.
   */
  mapPayload?: (raw: TPayload) => AppTokenPayload;
}

// Extend Fastify types
declare module 'fastify' {
  interface FastifyRequest {
    userPayload?: AppTokenPayload;
  }

  interface FastifyRouteConfig {
    auth?: IAuthConfig;
  }

  interface FastifyContextConfig {
    auth?: IAuthConfig;
  }
}
