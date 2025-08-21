import { ConfigurationError, ForbiddenError } from "@intterra/errors";
import type {
  IAuthorizationService,
  Principal,
  Resource,
  AuthorizationGranularity,
} from "./authorization-service.types";
import { EnforceContext, type Enforcer } from "casbin";

export class CasbinAuthorizationService implements IAuthorizationService {
  constructor(private readonly enforcer: Enforcer) {}

  static getEnforcementContext(level: AuthorizationGranularity): EnforceContext {
    if (level === "coarse") {
      return new EnforceContext("r2", "p2", "e2", "m2");
    } else if (level === "fine") {
      return new EnforceContext("r", "p", "e", "m");
    } else {
      throw new ConfigurationError(`Unknown authorization level: ${level}`);
    }
  }

  async can(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity,
  ): Promise<boolean> {
    const effectiveLevel = level ?? "fine";
    const ctx = CasbinAuthorizationService.getEnforcementContext(effectiveLevel);
    const result = await this.enforcer.enforce(ctx, principal.userId, principal.tenantId, obj.kind, act);
    if (typeof result === "boolean") {
      return result;
    } else {
      throw new ConfigurationError(
        `Casbin enforcer.enforce returned non-boolean value: ${JSON.stringify(
          result
        )} for principal: ${JSON.stringify(
          principal
        )}, action: ${act}, object: ${JSON.stringify(obj)}`
      );
    }
  }

  async enforceOrThrow(
    principal: Principal,
    act: string,
    obj: Resource,
    level?: AuthorizationGranularity
  ): Promise<void> {
    const effectiveLevel = level ?? "fine";
    const ok = await this.can(principal, act, obj, effectiveLevel);
    if (!ok) {
      // Add minimal principal context for debugging (userId and tenantId, avoid PII)
      throw new ForbiddenError(`You are not authorized to perform this action ${act} on ${obj.kind}. (userId=${principal.userId.attributes.value} tenantId=${principal.tenantId.attributes.value})`
      );
    }
  }
}
