import type { IRoleService } from '@domain/interfaces/role-service';
import type { IRoleRepository, PermissionAttributes } from '@domain/interfaces/role-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';
import type { Principal } from '@intterra/authz';

export class RoleService implements IRoleService {
  private readonly _roleRepo: IRoleRepository;
  constructor(roleRepo: IRoleRepository) {
    this._roleRepo = roleRepo;
  }

  async getRolesByTenantId(tenantId: string): Promise<Role[]> {
    return this._roleRepo.getRolesByTenant(new UUID(tenantId));
  }

  async getRoleById(
    tenantId: UUID,
    roleId: UUID,
    _principal: Principal,
    opts?: { includePermissions?: boolean },
  ): Promise<{ role: Role; permissions: PermissionAttributes[] } | null> {
    return this._roleRepo.getRoleById(tenantId, roleId, opts);
  }
}
