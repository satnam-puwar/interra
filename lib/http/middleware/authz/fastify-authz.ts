import type { Principal } from "@intterra/authz";
import { ForbiddenError, ConfigurationError } from "@intterra/errors";
import type { FastifyPluginCallback, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { getAuthenticatedUser } from "../authn/";
import type {
  FastifyAuthzPluginOptions,
  IAuthzConfig,
} from "./fastify-authz.types";
import { mapAppTokenPayloadToPrincipal } from "./map-app-token-payload-to-principal";

const plugin: FastifyPluginCallback<FastifyAuthzPluginOptions> = (
  fastify,
  opts,
  done
) => {
  const {
    authorizationService,
    getPrincipal = (req): Principal | Promise<Principal> => {
      // default strategy to fetch the authenticated user
      const userPayload = getAuthenticatedUser(req);
      return mapAppTokenPayloadToPrincipal(userPayload);
    },
    hook = "preHandler",
    authorizationCheckLevel = "coarse",
  } = opts;

  if (authorizationService === undefined || authorizationService === null) {
    throw new ConfigurationError(
      "authorizationService must be provided to fastify-authz"
    );
  }

  async function checkAuthz(req: FastifyRequest): Promise<void> {
    // Skip the check if the endpoint allows users to skip authorization checks
    if (req.routeOptions?.config?.skipAuth === true) {
      return;
    }

    const config: IAuthzConfig | undefined = req?.routeOptions?.config?.authz;
    if (!config) return; // no authz config => skip

    const resolvePrincipal = config.getPrincipal ?? getPrincipal;
    const principal: Principal = await resolvePrincipal(req);

    // capture the principal so it can be used downstream in requests
    req.principal = principal;

    const requirements =
      config.requires === undefined
        ? []
        : Array.isArray(config.requires)
          ? config.requires
          : [config.requires];

    const mode = config.mode ?? "any";

    if (requirements.length > 0) {
      // Run all enforcements
      const results = await Promise.all(
        requirements.map(async (r) => {
          const resourceOrPromise = typeof r.resource === "function"
            ? r.resource(req)
            : r.resource;
          // Await if resourceOrPromise is a Promise
          const resource = resourceOrPromise instanceof Promise
            ? await resourceOrPromise
            : resourceOrPromise;
          return authorizationService.can(principal, r.action, resource, authorizationCheckLevel);
        })
      );

      const allowed =
        mode === "all" ? results.every(Boolean) : results.some(Boolean);
      if (!allowed) {
        throw new ForbiddenError(
          "You are not authorized to perform this action."
        );
      }
    }
  }

  // extend the fastify instance to include the authorizationService
  fastify.decorate("authz", opts.authorizationService);

  // Decorate request with principal if not already present
  if (!fastify.hasRequestDecorator("principal")) {
    fastify.decorateRequest("principal", { authenticated: false } as Principal);
  }

  // Register the hook at the selected lifecycle stage
  fastify.addHook(hook, checkAuthz);

  done();
};

export default fp(plugin, {
  name: "fastify-authz",
});
