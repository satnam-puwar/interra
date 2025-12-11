import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { TenantLoginPolicy, TenantLoginPolicyAttributes } from '@domain/entities/tenant-login-policy';
import type { TenantLoginPolicyLockConfiguration } from '@domain/entities/tenant-login-policy';
export interface UpdateLoginPolicyPayload {
  tenantId: UUID;
  maxFailedAttempts: number;
  lockConfiguration: TenantLoginPolicyLockConfiguration;
  loginPolicyName?: string;
  loginPolicyDescription?: string;
}

export interface ILoginPolicyService {
  setLoginPolicy(principal: Principal, body: TenantLoginPolicyAttributes): Promise<TenantLoginPolicy>;
  getLoginPolicy(principal: Principal, tenantId: UUID): Promise<TenantLoginPolicy>;
  updateLoginPolicy(principal: Principal, payload: UpdateLoginPolicyPayload): Promise<TenantLoginPolicy>;
}
