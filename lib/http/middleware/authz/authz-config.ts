import { BadValueError } from "@intterra/errors";
import { getAuthenticatedUser } from "../authn";
import type { IAuthzConfig } from "./fastify-authz.types";
import { mapAppTokenPayloadToSubject } from "./map-app-token-payload-to-subject";

export const authzConfig: IAuthzConfig = {
  getTenantId(req) {
    // pull from the current user if this header is not found
    let tenantId = req.sub?.dom;

    // Node/Fastify lower-cases header keys:
    const raw = req.headers["x-tenant-id"];
    if (typeof raw === "string" && raw != null && raw.trim() !== "") {
      tenantId = raw.trim();
      // validate the value
      if (!(/^[a-zA-Z0-9_-]{1,64}$/).test(tenantId)) {
        throw new BadValueError("Invalid x-tenant-id");
      }
    }

    return tenantId;
  },

  getSubject(req) {
    // default strategy to fetch the authenticated user
    const userPayload = getAuthenticatedUser(req);
    return mapAppTokenPayloadToSubject(userPayload);
  },

  resourceBase(req) {
    return { dom: this.getTenantId(req) };
  },
};
