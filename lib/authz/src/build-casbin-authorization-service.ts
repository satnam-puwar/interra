import type { IAuthorizationService } from "./authorization-service.types";
import { buildEnforcer } from "./build-enforcer";
import { CasbinAuthorizationService } from "./casbin-authorization-service";

export async function buildCasbinAuthorizationService(): Promise<IAuthorizationService> {
  const enforcer = await buildEnforcer();
  return new CasbinAuthorizationService(enforcer);
}
