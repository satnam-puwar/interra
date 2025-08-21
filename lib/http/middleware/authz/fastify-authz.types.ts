import type { AuthorizationGranularity, IAuthorizationService, Resource, Principal } from "@intterra/authz";
import type { UUID } from "@intterra/shared-domain/value-objects";
import type { FastifyRequest } from "fastify";

/**
 * A single permission check. Map this to your Casbin model tuple (principal, obj, act).
 */

export type AuthzRequirement = {
  /**
   * The resource to check. Can be a Resource, a Promise<Resource>, or a function returning either.
   * This supports async resource resolvers.
   */
  resource: Resource | Promise<Resource> | ((req: FastifyRequest) => Resource | Promise<Resource>);
  action: string;
};

/**
 * Configure how multiple checks should be evaluated.
 * - "any" (default): pass if ANY requirement is granted.
 * - "all": pass only if ALL requirements are granted.
 */
export type AuthzMode = "any" | "all";

export interface IAuthzConfig {
  /**
   * One or more requirements for this route.
   */
  requires?: AuthzRequirement | AuthzRequirement[];

  /**
   * Evaluation mode across multiple requirements. Defaults to "any".
   */
  mode?: AuthzMode;

  /**
   * Optional override to derive principal for this route (else plugin default is used).
   */
  getPrincipal?: (req: FastifyRequest) => Principal | Promise<Principal>;

  /**
   * Get the tenant ID for the request (optional).
   */
  getTenantId?: (req: FastifyRequest) => UUID | undefined;

  /**
   * Build a base resource you’ll spread into your domain objects
   */
  resourceBase(req: FastifyRequest): Pick<Resource, "dom">;
}

export interface FastifyAuthzPluginOptions {
  // /**
  //  * Your Casbin enforcer instance (already initialized with model + policy).
  //  */
  authorizationService: IAuthorizationService;

  /**
   * How to produce the principal from a request (e.g., user id or role).
   * You can override per-route via config.principal.
   */
  getPrincipal?: (req: FastifyRequest) => Principal | Promise<Principal>;

  /**
   * Optional hook order position. Defaults to preHandler.
   */
  hook?: "onRequest" | "preParsing" | "preValidation" | "preHandler";

  /**
   * The authorization granularity level. Default is "coarse".
   */
  authorizationCheckLevel?: AuthorizationGranularity;
}


declare module "fastify" {
  interface FastifyRequest {
    principal?: Principal;
  }

  interface FastifyInstance {
    authz: IAuthorizationService;
  }

  interface FastifyRouteConfig {
    authz?: IAuthzConfig;
  }

  interface FastifyContextConfig {
    authz?: IAuthzConfig;
  }
}
