import type { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Represents a principal (user) within the system.
 *
 * @property authenticated - Indicates whether the principal is authenticated.
 * @property userId - The unique identifier of the user.
 * @property tenantId - The unique identifier of the tenant to which the user belongs.
 */
export type Principal = {
  authenticated: boolean;
  userId: UUID;
  tenantId: UUID;
};

/**
 * Represents the level of detail for authorization checks.
 * - `'coarse'`: Authorization is applied at a broad or general level.
 * - `'fine'`: Authorization is applied at a more detailed or granular level.
 */
export type AuthorizationGranularity = 'coarse' | 'fine';

/**
 * Resource represents an object to be protected by authorization.
 *
 * The index signature [k: string]: unknown allows arbitrary extra properties for flexibility,
 * but this weakens type safety. Prefer using discriminated unions for known resource "kind" values,
 * or make Resource generic (e.g., Resource<T = Record<string, unknown>>) so callers can supply the exact shape
 * for extra properties. Avoid using the index signature for sensitive or critical fields.
 */
export type Resource = {
  kind: string;
  id?: string;
  dom?: string | undefined;
  ownerId?: string;
  [k: string]: unknown;
};

/**
 * Interface for an authorization service that determines whether a principal
 * is permitted to perform specific actions on a resource.
 */
export interface IAuthorizationService {
  /**
   * Checks if the given principal is authorized to perform the specified action
   * on the provided resource at the given authorization granularity level.
   *
   * @param principal - The entity (user, service, etc.) requesting authorization.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource on which the action is to be performed.
   * @param level - (Optional) The granularity level of authorization to check.
   * @returns A promise that resolves to `true` if authorized, otherwise `false`.
   */
  can(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity,
  ): Promise<boolean>;

  /**
   * Enforces authorization for the given principal to perform the specified action
   * on the provided resource at the given authorization granularity level.
   * Throws an error if the action is not permitted.
   *
   * @param principal - The entity (user, service, etc.) requesting authorization.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource on which the action is to be performed.
   * @param level - (Optional) The granularity level of authorization to enforce.
   * @throws {Error} If the principal is not authorized to perform the action.
   * @returns A promise that resolves if authorized, otherwise rejects.
   */
  enforceOrThrow(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity,
  ): Promise<void>;
}
