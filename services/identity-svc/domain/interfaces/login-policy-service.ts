import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';
export interface SetLoginPolicyRequest {
  tenantId: UUID;
  maxFailedAttempts: number;
  lockDuration: number;
  lockDurationUnit: string;
  loginPolicyName: string;
  loginPolicyDescription?: string | null | undefined;
}

export interface ILoginPolicyService {
  setLoginPolicy(principal: Principal, body: SetLoginPolicyRequest): Promise<TenantLoginPolicy>;
  getLoginPolicy(principal: Principal, tenantId: UUID): Promise<TenantLoginPolicy>;
}
