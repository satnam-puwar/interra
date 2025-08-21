
import { BadValueError } from "@intterra/errors";
import { UUID } from "@intterra/shared-domain/value-objects";
import { getAuthenticatedUser } from "../authn";
import type { IAuthzConfig } from "./fastify-authz.types";
import { mapAppTokenPayloadToPrincipal } from "./map-app-token-payload-to-principal";

/**
 * Tenant ID must be 1-64 characters, alphanumeric, underscore, or hyphen.
 */
export const TENANT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const authzConfig: IAuthzConfig = {
  getTenantId(req) {
    // Node/Fastify lower-cases header keys:
    const raw = req.headers["x-tenant-id"];
    if (typeof raw === "string" && raw.trim() !== "") {
      const tenantId = raw.trim();
      // validate the value
      if (!TENANT_ID_REGEX.test(tenantId)) {
        throw new BadValueError("Invalid x-tenant-id");
      }

      return new UUID(tenantId);
    }

    // pull from the current user if this header is not found
    return req.principal?.tenantId;
  },

  getPrincipal(req) {
    // default strategy to fetch the authenticated user
    const userPayload = getAuthenticatedUser(req);
    return mapAppTokenPayloadToPrincipal(userPayload);
  },

  resourceBase(req) {
    // If getTenantId is not defined, return dom as undefined
    const tenantId = typeof this.getTenantId === 'function' ? this.getTenantId(req) : undefined;
    return { dom: tenantId };
  },
};
