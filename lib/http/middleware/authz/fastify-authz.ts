import type { Subject } from "@intterra/authz";
import { ForbiddenError } from "@intterra/errors";
import type { FastifyPluginCallback, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { getAuthenticatedUser } from "../authn/";
import type { FastifyAuthzPluginOptions, IAuthzConfig } from "./fastify-authz.types";
import { mapAppTokenPayloadToSubject } from "./map-app-token-payload-to-subject";

const plugin: FastifyPluginCallback<FastifyAuthzPluginOptions> = (
  fastify,
  opts,
  done
) => {
  const {
    // authorizationService,
    getSubject = (req): Subject | Promise<Subject> => {
      // default strategy to fetch the authenticated user
      const userPayload = getAuthenticatedUser(req);
      return mapAppTokenPayloadToSubject(userPayload);
    },
    hook = "preHandler",
  } = opts;

  async function checkAuthz(req: FastifyRequest): Promise<void> {
    // Skip the check if the endpoint allows users to skip authorization checks
    if (req.routeOptions?.config?.skipAuth === true) {
      return;
    }

    const config: IAuthzConfig | undefined = req?.routeOptions?.config?.authz;
    if (!config) return; // no authz config => skip

    const subject: Subject = config.getSubject
      ? await config.getSubject(req)
      : await getSubject(req);

    // capture the sub so it can be used downstream in requests
    req.sub = subject;

    const requirements = Array.isArray(config.requires)
      ? config.requires!
      : [config.requires!];

    const mode = config.mode ?? "any";

    const authorizationService = req.server.authz;

    // Run all enforcements
    const results = await Promise.all(
      requirements.map(async (r) => {
        const resource = typeof r.resource === "function" ? r.resource(req) : r.resource;
        return authorizationService.can(subject, r.action, resource);
      })
    );

    const allowed =
      mode === "all" ? results.every(Boolean) : results.some(Boolean);
    if (allowed === false) {
      throw new ForbiddenError(
        "You are not authorized to perform this action."
      );
    }
  }
  // extend the fastify instance to include the authorizationService
  fastify.decorate("authz", opts.authorizationService);

  // Register the hook at the selected lifecycle stage
  fastify.addHook(hook, checkAuthz);

  done();
};

export default fp(plugin, {
  name: "fastify-authz",
});
