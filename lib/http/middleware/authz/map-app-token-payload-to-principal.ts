/**
 * Maps an application token payload to a `Principal` object.
 *
 * This function checks if the provided `AppTokenPayload` is valid and contains the required
 * `userId` and `tenantId` fields. If the payload is missing it returns
 * an unauthenticated principal. If the payload is invalid it throws an `UnauthorizedError`.
 *
 * @param user - The application token payload to map, or `undefined` if not present.
 * @returns A `Principal` object representing the authenticated or unauthenticated user.
 * @throws {UnauthorizedError} If the payload is missing `userId` or `tenantId`.
 */
import type { Principal } from '@intterra/authz';
import { UnauthorizedError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AppTokenPayload } from '../authn';

/**
 * Default UUID value (all zeros).
 */
export const DEFAULT_UUID = new UUID('00000000-0000-0000-0000-000000000000');

/**
 * Default Principal instance: unauthenticated, with default UUIDs.
 */
export const DEFAULT_PRINCIPAL: Principal = Object.freeze({
  authenticated: false,
  userId: DEFAULT_UUID,
  tenantId: DEFAULT_UUID,
} as Principal);

export function mapAppTokenPayloadToPrincipal(user?: AppTokenPayload): Principal {
  if (user === undefined || user === null) {
    return DEFAULT_PRINCIPAL;
  }

  if (user.userId === undefined || user.userId === null) {
    throw new UnauthorizedError('User is not authenticated: missing userId');
  }

  if (user.tenantId === undefined || user.tenantId === null) {
    throw new UnauthorizedError('User is not authenticated: missing tenantId');
  }

  return {
    authenticated: true,
    userId: user.userId,
    tenantId: user.tenantId,
  };
}
