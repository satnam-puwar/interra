import type { Role } from '@domain/entities/role';

export interface IRoleService {
  /**
   * Get all active roles available to the provided tenant.
   */
  getRolesByTenantId(tenantId: string): Promise<Role[]>;
}
