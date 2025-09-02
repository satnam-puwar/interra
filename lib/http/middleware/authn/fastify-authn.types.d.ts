import type { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';
import type { IAuthConfig } from '../authz/fastify-authz.types';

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
 * @property jwtSecret - Optional JWT secret for testing or local override. If not provided, `process.env.JWT_SECRET` is used.
 * @property ignoreRoute - Function to determine if the plugin should ignore a route. Receives the Fastify request and returns a boolean or a Promise resolving to a boolean.
 * @property hook - Optional hook order position for the plugin. Can be one of `'onRequest'`, `'preParsing'`, `'preValidation'`, or `'preHandler'`. Defaults to `'onRequest'`.
 * @property validateToken - Optional function to validate the decoded JWT token payload. Receives the token payload and returns a boolean or a Promise resolving to a boolean.
 */
export interface FastifyAuthnPluginOptions {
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
    payload: AppTokenPayloadDTO,
  ) => boolean | Promise<boolean>;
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
