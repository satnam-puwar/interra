import type { Principal } from "@intterra/authz";
import { ForbiddenError } from "@intterra/errors";
import type { AppTokenPayload } from "../authn";

export function mapAppTokenPayloadToPrincipal(user: AppTokenPayload): Principal {
  if (user === undefined || user === null) {
    throw new ForbiddenError("User is not authenticated");
  }
  if (user.userId === undefined || user.userId === null) {
    throw new ForbiddenError("User is not authenticated: missing userId");
  }
  if (user.tenantId === undefined || user.tenantId === null) {
    throw new ForbiddenError("User is not authenticated: missing tenantId");
  }
  return {
    authenticated: true,
    userId: user.userId,
    tenantId: user.tenantId,
  };
}
