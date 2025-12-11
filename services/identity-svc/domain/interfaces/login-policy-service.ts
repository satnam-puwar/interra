import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { TenantLoginPolicy, TenantLoginPolicyAttributes } from '@domain/entities/tenant-login-policy';

export interface ILoginPolicyService {
  setLoginPolicy(principal: Principal, body: TenantLoginPolicyAttributes): Promise<TenantLoginPolicy>;
  getLoginPolicy(principal: Principal, tenantId: UUID): Promise<TenantLoginPolicy>;
}
