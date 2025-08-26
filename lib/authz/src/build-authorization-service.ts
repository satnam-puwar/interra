import type { Enforcer } from 'casbin';
import type { IAuthorizationService } from './authorization-service.types';
import { buildEnforcer } from './build-enforcer';
import { CasbinAuthorizationService } from './casbin-authorization-service';

export async function buildCasbinAuthorizationService(
  enforcer?: Enforcer,
): Promise<IAuthorizationService> {
  enforcer ??= await buildEnforcer();
  return new CasbinAuthorizationService(enforcer);
}

export function buildAlwaysTrueAuthorizationService(): IAuthorizationService {
  return {
    can: async () => Promise.resolve(true),
    enforceOrThrow: async () => Promise.resolve(),
  };
}
