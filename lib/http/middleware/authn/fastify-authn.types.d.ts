export interface AppTokenPayload {
  sessionId: string;
  userId: string;
  email?: string;
  externalAuthUserId: string;
  iat: number;
  tenantId: string;
  roles: string[];
}

export interface FastifyAuthnPluginOptions {
  /**
   * How to determine if this plugin should ignore a route
   */
  ignoreRoute?: (req: FastifyRequest) => boolean | Promise<boolean>;

  /**
   * Optional hook order position. Defaults to onRequest.
   */
  hook?: "onRequest" | "preParsing" | "preValidation" | "preHandler";
}

// Extend Fastify types
declare module "fastify" {
  interface FastifyRequest {
    userPayload?: AppTokenPayload;
  }

  interface FastifyRouteConfig {
    skipAuth?: boolean;
  }

  interface FastifyContextConfig {
    skipAuth?: boolean;
  }
}
