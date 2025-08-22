import type { Enforcer } from 'casbin';
import type { IAuthorizationService } from './authorization-service.types';
import { buildEnforcer } from './build-enforcer';
import { CasbinAuthorizationService } from './casbin-authorization-service';

let cachedEnforcer: Enforcer | undefined;

export async function buildCasbinAuthorizationService(
  enforcer?: Enforcer,
): Promise<IAuthorizationService> {
  if (enforcer) {
    return new CasbinAuthorizationService(enforcer);
  }
  if (cachedEnforcer) {
    return new CasbinAuthorizationService(cachedEnforcer);
  }
  cachedEnforcer = await buildEnforcer();
  return new CasbinAuthorizationService(cachedEnforcer);
}

export function buildAlwaysTrueAuthorizationService(): IAuthorizationService {
  return {
    can: async () => Promise.resolve(true),
    enforceOrThrow: async () => Promise.resolve(),
  };
}
