import type { UUID } from '@intterra/shared-domain/value-objects';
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
  email?: string;
  externalAuthUserId: string;
  iat: number;
  roles: string[];
}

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
}

// Extend Fastify types
declare module 'fastify' {
  interface FastifyRequest {
    userPayload?: AppTokenPayload;
  }

  declare module 'fastify' {
    interface FastifyRouteConfig {
      auth?: IAuthConfig;
    }

    interface FastifyContextConfig {
      auth?: IAuthConfig;
    }
  }
}
