import type { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantLoginPolicy } from '@domain/entities/tenant-login-policy';

export interface ILoginPolicyRepo {
  save(policy: TenantLoginPolicy): Promise<TenantLoginPolicy>;
  getLoginPolicy(tenantId: UUID): Promise<TenantLoginPolicy | null>;
}
