import { ConfigurationError, ForbiddenError } from '@intterra/errors';
import type {
  IAuthorizationService,
  Principal,
  Resource,
  AuthorizationGranularity,
} from './authorization-service.types';
import { EnforceContext, type Enforcer } from 'casbin';

/**
 * Service for performing authorization checks using Casbin.
 *
 * The `CasbinAuthorizationService` implements the `IAuthorizationService` interface and provides methods
 * to determine whether a given principal (user) is authorized to perform an action on a resource,
 * supporting both "coarse" (role-based) and "fine" (attribute/resource-based) authorization granularities.
 *
 * @remarks
 * - Uses a Casbin `Enforcer` instance to evaluate policies.
 * - Throws `ConfigurationError` if principal attributes are invalid or if the enforcer returns unexpected results.
 * - Throws `ForbiddenError` if authorization fails in `enforceOrThrow`.
 * - Provides detailed error messages with minimal principal context for debugging, avoiding PII.
 *
 * @example
 * ```typescript
 * const service = new CasbinAuthorizationService(enforcer);
 * const allowed = await service.can(principal, 'read', resource, 'fine');
 * if (!allowed) {
 *   // Handle unauthorized access
 * }
 * ```
 *
 * @see {@link IAuthorizationService}
 * @see {@link Enforcer}
 * @see {@link EnforceContext}
 * @see {@link ConfigurationError}
 * @see {@link ForbiddenError}
 */
/**
 * Service for performing authorization checks using Casbin, supporting both coarse-grained and fine-grained enforcement.
 *
 * - Coarse-grained checks depend on the principal's roles, the resource's kind, and the requested action only.
 * - Fine-grained checks operate at the user level and can consider the full resource object.
 *
 * Provides methods to check permissions (`can`, `canCoarse`, `canFine`) and to enforce authorization with error throwing (`enforceOrThrow`).
 * Also includes static utility for selecting the appropriate Casbin enforcement context based on the desired granularity.
 */
export class CasbinAuthorizationService implements IAuthorizationService {
  constructor(private readonly enforcer: Enforcer) {}

  /**
   * Returns an `EnforceContext` instance configured for the specified authorization granularity level.
   *
   * @param level - The desired authorization granularity, either `'coarse'` or `'fine'`.
   *   - `'coarse'`: Uses the context identifiers `'r2'`, `'p2'`, `'e2'`, and `'m2'`.
   *   - `'fine'`: Uses the context identifiers `'r'`, `'p'`, `'e'`, and `'m'`.
   * @returns An `EnforceContext` object initialized with the appropriate identifiers for the given level.
   * @throws {ConfigurationError} If the provided `level` is not recognized.
   */
  static getEnforcementContext(level: AuthorizationGranularity): EnforceContext {
    if (level === 'coarse') {
      return new EnforceContext('r2', 'p2', 'e2', 'm2');
    } else if (level === 'fine') {
      return new EnforceContext('r', 'p', 'e', 'm');
    } else {
      throw new ConfigurationError(`Unknown authorization level: ${String(level)}`);
    }
  }

  /**
   * Determines whether the given principal is authorized to perform a specified action
   * on a resource at a coarse-grained level using Casbin enforcement to check if the user is assign a role with
   * requested permission.
   *
   * @param principal - The principal (user or entity) whose permissions are being checked.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource on which the action is to be performed.
   * @returns A promise that resolves to `true` if the principal is authorized, or `false` otherwise.
   * @throws {ConfigurationError} If the principal's attributes are invalid or if the enforcer returns a non-boolean value.
   */
  async canCoarse(principal: Principal, act: string, obj: Resource): Promise<boolean> {
    const ctx = CasbinAuthorizationService.getEnforcementContext('coarse');
    const tenantId: string = obj.tenant ?? principal.tenantId?.attributes?.value;
    const userId: string = principal.userId?.attributes?.value;

    if (!tenantId || !userId) {
      throw new ConfigurationError('Invalid principal attributes');
    }

    if (!obj.kind || typeof obj.kind !== 'string' || obj.kind.trim() === '') {
      throw new ConfigurationError('Resource kind is missing or empty');
    }

    if (obj.service == null || typeof obj.service !== 'string' || obj.service.trim() === '') {
      throw new ConfigurationError('Resource service is missing or empty');
    }
    const roles = await this.enforcer.getRolesForUser(userId, tenantId);

    for (const role of roles) {
      const allowed = await this.enforcer.enforce(ctx, tenantId, role, obj.kind, act, obj.service);
      if (allowed === true) return true;
      if (typeof allowed !== 'boolean') {
        throw new ConfigurationError(`Enforcer returned non-boolean for role ${role}`);
      }
    }
    return false;
  }

  /**
   * Determines whether the given principal is authorized to perform a specified action on a resource,
   * using Casbin enforcement with a 'fine' context. This checks if the individual principal is allowed
   * to perform the requested action on the specified resource.
   *
   * @param principal - The principal (user) whose permissions are being checked.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource object on which the action is to be performed.
   * @returns A promise that resolves to `true` if the principal is authorized, or `false` otherwise.
   * @throws {ConfigurationError} If the principal's attributes are invalid or if the Casbin enforcer returns a non-boolean result.
   */
  async canFine(principal: Principal, act: string, obj: Resource): Promise<boolean> {
    const tenantId: string = obj.tenant ?? principal.tenantId?.attributes?.value;
    const userId: string = principal.userId?.attributes?.value;

    if (!tenantId || !userId) {
      throw new ConfigurationError('Invalid principal attributes');
    }

    const ctx = CasbinAuthorizationService.getEnforcementContext('fine');

    if (obj.service == null || typeof obj.service !== 'string' || obj.service.trim() === '') {
      throw new ConfigurationError('Resource service is missing or empty');
    }

    const result = await this.enforcer.enforce(ctx, tenantId, userId, obj, act, obj.service);
    if (typeof result === 'boolean') {
      return result;
    } else {
      // Add minimal principal context for debugging (userId and tenantId, avoid PII)
      const { userId, tenantId } = principal;
      const userIdStr = userId?.attributes?.value ?? '<unknown>';
      const tenantIdStr = tenantId?.attributes?.value ?? '<unknown>';
      throw new ConfigurationError(
        `Casbin enforcer.enforce returned non-boolean value: ${JSON.stringify(
          result,
        )} action: ${act}, object: ${JSON.stringify(
          obj,
        )}, userId=${userIdStr} tenantId=${tenantIdStr}`,
      );
    }
  }

  /**
   * Determines whether the given principal is authorized to perform a specific action on a resource,
   * at the specified authorization granularity level.
   *
   * @param principal - The principal (user or entity) requesting authorization.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource on which the action is to be performed.
   * @param level - (Optional) The granularity level of authorization ('coarse' or 'fine'). Defaults to 'fine'.
   * @returns A promise that resolves to `true` if the principal is authorized, or `false` otherwise.
   * @throws {ConfigurationError} If an unknown authorization level is provided.
   */
  async can(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity,
  ): Promise<boolean> {
    const effectiveLevel = level ?? 'fine';
    // Coarse checks are for the roles associated with the principal
    if (effectiveLevel === 'coarse') {
      return await this.canCoarse(principal, act, obj);
    } else if (effectiveLevel === 'fine') {
      return await this.canFine(principal, act, obj);
    } else {
      throw new ConfigurationError(`Unknown authorization level: ${String(effectiveLevel)}`);
    }
  }

  /**
   * Enforces authorization for a given principal, action, and resource.
   * Throws a {@link ForbiddenError} if the principal is not authorized to perform the action.
   *
   * @param principal - The principal (user or service) attempting the action.
   * @param act - The action to be performed (e.g., 'read', 'write').
   * @param obj - The resource on which the action is attempted.
   * @param level - Optional granularity of authorization (defaults to 'fine').
   * @throws {ForbiddenError} If the principal is not authorized to perform the action.
   */
  async enforceOrThrow(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity,
  ): Promise<void> {
    const effectiveLevel = level ?? 'fine';
    const ok = await this.can(principal, act, obj, effectiveLevel);
    if (!ok) {
      // Add minimal principal context for debugging (userId and tenantId, avoid PII)
      const { userId, tenantId } = principal;
      const userIdStr = userId?.attributes?.value ?? '<unknown>';
      const tenantIdStr = tenantId?.attributes?.value ?? '<unknown>';
      throw new ForbiddenError(
        `You are not authorized to perform this action ${act} on ${obj.kind}. (userId=${userIdStr} tenantId=${tenantIdStr})`,
      );
    }
  }
}
