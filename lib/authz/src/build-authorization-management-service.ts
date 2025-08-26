import type { Enforcer } from 'casbin';
import type { IAuthorizationManagementService } from './authorization-service.types';
import { buildEnforcer } from './build-enforcer';
import { CasbinAuthorizationManagementService } from './casbin-authorization-management-service';

export async function buildCasbinAuthorizationManagementService(
  enforcer?: Enforcer,
): Promise<IAuthorizationManagementService> {
  enforcer ??= await buildEnforcer();
  return new CasbinAuthorizationManagementService(enforcer);
}
