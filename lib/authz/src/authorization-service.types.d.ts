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

export type EnforcerDriver = 'csv' | 'pg';

/**
 * Resource represents an object to be protected by authorization.
 *
 * The index signature [k: string]: unknown allows arbitrary extra properties for flexibility,
 * but this weakens type safety. Prefer using discriminated unions for known resource "kind" values,
 * or make Resource generic (e.g., Resource<T = Record<string, unknown>>) so callers can supply the exact shape
 * for extra properties. Avoid using the index signature for sensitive or critical fields.
 */
export type Resource = {
  /**
   * Required - kind of resource for authorization check
   */
  kind: string;
  /**
   * Optional - id of the resource used in authorization checks
   */
  id?: string | undefined;
  /**
   * Optional - tenant of the resource used in authorization checks
   */
  tenant?: string | undefined;
  /**
   * Optional - service that owns the resource
   */
  service?: string | undefined;

  /**
   * Optional - URI of the resource used in fine grained authorization checks
   * Prefer using `uri` over `id` for fine-grained checks when possible.
   */
  uri?: string | undefined;

  /**
   * Optional - additional properties for flexibility in resource representation.
   */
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

/**
 * Interface for managing authorization policies and group memberships.
 *
 * Provides methods to add or remove users from groups, and to create or delete
 * both fine-grained and coarse-grained authorization policies.
 */
export interface IAuthorizationManagementService {
  /**
   * Adds a user to a group within a specific tenant.
   *
   * @param userId - The unique identifier of the user to add.
   * @param tenantId - The unique identifier of the tenant.
   * @param groupName - The name of the group to add the user to.
   * @returns A promise that resolves when the operation is complete.
   */
  addUserToGroup(userId: string, tenantId: string, groupName: string): Promise<void>;

  /**
   * Removes a user from a group within a specific tenant.
   *
   * @param userId - The unique identifier of the user to remove.
   * @param tenantId - The unique identifier of the tenant.
   * @param groupName - The name of the group to remove the user from.
   * @returns A promise that resolves when the operation is complete.
   */
  removeUserFromGroup(userId: string, tenantId: string, groupName: string): Promise<void>;

  /**
   * Creates a fine-grained policy for a subject on a specific resource and action within a tenant.
   *
   * @param tenantId - The unique identifier of the tenant.
   * @param subject - The subject (user or group) to which the policy applies.
   * @param resourceUri - The URI of the resource to protect.
   * @param action - The action to allow (e.g., 'read', 'write').
   * @param service - The service that the resource belongs to.
   * @returns A promise that resolves when the policy is created.
   */
  createFineGrainedPolicy(
    tenantId: string,
    subject: string,
    resourceUri: string,
    action: string,
    service: string,
  ): Promise<void>;

  /**
   * Deletes a fine-grained policy for a subject on a specific resource and action within a tenant.
   *
   * @param tenantId - The unique identifier of the tenant.
   * @param subject - The subject (user or group) whose policy should be deleted.
   * @param resourceUri - The URI of the resource.
   * @param action - The action to remove (e.g., 'read', 'write').
   * @param service - The service that the resource belongs to.
   * @returns A promise that resolves when the policy is deleted.
   */
  deleteFineGrainedPolicy(
    tenantId: string,
    subject: string,
    resourceUri: string,
    action: string,
    service: string,
  ): Promise<void>;

  /**
   * Creates a coarse-grained policy for a role on a resource kind and action within a tenant.
   *
   * @param tenantId - The unique identifier of the tenant.
   * @param role - The role to which the policy applies (e.g., 'admin').
   * @param objKind - The kind of resource (e.g., 'document', 'project').
   * @param action - The action to allow (e.g., 'read', 'write').
   * @param service - The service that the resource belongs to.
   * @returns A promise that resolves when the policy is added.
   */
  createCoarseGrainedPolicy(
    tenantId: string,
    role: string,
    objKind: string,
    action: string,
    service: string,
  ): Promise<void>;

  /**
   * Deletes a coarse-grained policy for a role on a resource kind and action within a tenant.
   *
   * @param tenantId - The unique identifier of the tenant.
   * @param role - The role whose policy should be deleted.
   * @param objKind - The kind of resource (e.g., 'document', 'project').
   * @param action - The action to remove (e.g., 'read', 'write').
   * @param service - The service that the resource belongs to.
   * @returns A promise that resolves when the policy is deleted.
   */
  deleteCoarseGrainedPolicy(
    tenantId: string,
    role: string,
    objKind: string,
    action: string,
    service: string,
  ): Promise<void>;
}
