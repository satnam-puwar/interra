import type { Subject } from "@intterra/authz";
import type { AppTokenPayload } from "../authn/fastify-authn";
import { ForbiddenError } from "@intterra/errors";

export function mapAppTokenPayloadToSubject(user: AppTokenPayload): Subject {
  if (user === undefined || user === null) {
    throw new ForbiddenError("User is not authenticated");
  }

  return {
    id: user.userId,
    dom: user.tenantId,
    roles: user.roles ?? []
  };
}
