import type { Role } from '@domain/entities/role';

export interface IRoleService {
  /**
   * Get all active roles available to the provided tenant.
   */
  getRolesByTenantId(tenantId: string): Promise<Role[]>;
  /**
   * Get a specific role by tenantId and role id.
   * Returns null if not found.
   */
  getRoleById(tenantId: string, id: string): Promise<Role | null>;
}
