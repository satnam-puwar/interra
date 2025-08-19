import type { IAuthorizationService, Resource, Subject } from "@intterra/authz";
import type { FastifyRequest } from "fastify";

/**
 * A single permission check. Map this to your Casbin model tuple (sub, obj, act).
 */
export type AuthzRequirement = {
  resource: Resource | ((req: FastifyRequest) => Resource);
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
   * Optional override to derive subject for this route (else plugin default is used).
   */
  getSubject?: (req: FastifyRequest) => Subject | Promise<Subject>;

  /**
   * Get the tenant ID for the request.
   */
  getTenantId(req: FastifyRequest): string | undefined;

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
   * How to produce the subject ("sub") from a request (e.g., user id or role).
   * You can override per-route via config.subject.
   */
  getSubject?: (req: FastifyRequest) => Subject | Promise<Subject>;

  /**
   * Optional hook order position. Defaults to preHandler.
   */
  hook?: "onRequest" | "preParsing" | "preValidation" | "preHandler";
}


declare module "fastify" {
  interface FastifyRequest {
    sub?: Subject;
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
