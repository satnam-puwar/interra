import type { Role } from '@domain/entities/role';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { PermissionAttributes } from './role-repo';
export interface IRoleService {
  /**
   * Get all active roles available to the provided tenant.
   */
  getRolesByTenantId(tenantId: string): Promise<Role[]>;
  /**
   * Get a specific role by tenantId and role id.
   * Returns null if not found.
   */
  getRoleById(
    tenantId: UUID,
    roleId: UUID,
    principal: Principal,
    opts?: { includePermissions?: boolean },
  ): Promise<{ role: Role; permissions: PermissionAttributes[] } | null>;
}
