import type { Principal } from '@intterra/authz';
import { ForbiddenError, UnauthorizedError } from '@intterra/errors';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { FastifyAuthzPluginOptions, IAuthConfig } from './fastify-authz.types';
import {
  DEFAULT_PRINCIPAL,
  mapAppTokenPayloadToPrincipal,
} from './map-app-token-payload-to-principal';

/**
 * Fastify plugin for authorization (authz) middleware.
 *
 * This plugin integrates an authorization service into Fastify, allowing you to enforce
 * authorization requirements on routes using a configurable strategy.
 *
 * @param fastify - The Fastify instance.
 * @param opts - Plugin options, including:
 *   - authorizationService: The service used to check permissions.
 *   - getPrincipal: (optional) Function to extract the Principal from the request.
 *   - hook: (optional) Fastify lifecycle hook to register the middleware (default: "preHandler").
 *   - authorizationCheckLevel: (optional) Level of authorization check (default: "coarse").
 *
 * Usage:
 * fastify.register(fastifyAuthz, {
 *   authorizationService,
 *   getPrincipal: (req) => ...,
 *   hook: "preHandler",
 *   authorizationCheckLevel: "coarse"
 * });
 *
 * Route-level config example:
 * {
 *   config: {
 *     auth: {
 *       requires: [{ action: "read", resource: "document" }],
 *       mode: "all", // or "any"
 *       allowAnonymous: false
 *     }
 *   }
 * }
 */
const plugin: FastifyPluginCallback<FastifyAuthzPluginOptions> = (fastify, opts, done) => {
  const {
    authorizationService,
    // default strategy to fetch the user principal
    getPrincipal = (req): Principal | Promise<Principal> => {
      return mapAppTokenPayloadToPrincipal(req.userPayload);
    },
    hook = 'preHandler',
    authorizationCheckLevel = 'coarse',
  } = opts;

  async function checkAuthz(req: FastifyRequest): Promise<void> {
    // Retrieve the authorization configuration for the current route
    const config: IAuthConfig | undefined = req?.routeOptions?.config?.auth;

    let principal: Principal | null = null;
    try {
      principal = await getPrincipal(req);
    } catch (err) {
      // If anonymous allowed, assign anonymous principal and continue
      if (config?.allowAnonymous === true) {
        req.log.warn({ error: err }, 'Failed to extract user principal using anonymous principal');
        principal = DEFAULT_PRINCIPAL;
      } else {
        req.log.warn({ error: err }, 'Failed to extract user principal');
        throw err;
      }
    }

    // Always set req.principal before any early return
    req.principal = principal;

    if (!config) {
      return;
    }
    // Skip the check if the endpoint allows anonymous access
    if (config.allowAnonymous == true) {
      return;
    }

    if (!Boolean(principal.authenticated)) {
      throw new UnauthorizedError('User is not authenticated');
    }

    const requirements = config.requires ?? [];
    const mode = config.mode ?? 'any';
    if (requirements.length === 0) {
      return;
    }
    // Run all enforcements
    const results = await Promise.all(
      requirements.map(async r => {
        try {
          const resource = typeof r.resource === 'function' ? r.resource(req) : r.resource;
          return authorizationService.can(
            principal,
            r.action,
            await resource,
            authorizationCheckLevel,
          );
        } catch (error) {
          // Log the error for debugging but return false to deny access
          req.log.error({ error, requirement: r }, 'Failed to resolve resource for authorization');
          return false;
        }
      }),
    );

    const allowed = mode === 'all' ? results.every(Boolean) : results.some(Boolean);
    if (!Boolean(allowed)) {
      throw new ForbiddenError('You are not authorized to perform this action.');
    }
  }

  // extend the fastify instance to include the authorizationService
  fastify.decorate('authz', opts.authorizationService);

  // Decorate request with principal if not already present
  if (!fastify.hasRequestDecorator('principal')) {
    fastify.decorateRequest('principal');
  }

  // Register the hook at the selected lifecycle stage
  fastify.addHook(hook, checkAuthz);

  done();
};

export default fp(plugin, {
  name: 'fastify-authz',
});
