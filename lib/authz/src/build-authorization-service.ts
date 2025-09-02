import type { Enforcer } from 'casbin';
import type {
  IAuthorizationManagementService,
  IAuthorizationService,
} from './authorization-service.types';
import { CasbinAuthorizationService } from './casbin-authorization-service';

export async function buildCasbinAuthorizationService(
  enforcer: Enforcer,
): Promise<IAuthorizationService> {
  return Promise.resolve(new CasbinAuthorizationService(enforcer));
}

export function buildAlwaysTrueAuthorizationService(): IAuthorizationService {
  return {
    can: async () => Promise.resolve(true),
    enforceOrThrow: async () => Promise.resolve(),
  };
}

export function buildNoOptAuthorizationManagementService(): IAuthorizationManagementService {
  return {
    addUserToGroup: async () => Promise.resolve(),
    removeUserFromGroup: async () => Promise.resolve(),
    createFineGrainedPolicy: async () => Promise.resolve(),
    createCoarseGrainedPolicy: async () => Promise.resolve(),
    deleteCoarseGrainedPolicy: async () => Promise.resolve(),
    deleteFineGrainedPolicy: async () => Promise.resolve(),
  };
}
