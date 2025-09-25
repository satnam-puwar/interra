import type {
  IRoleService,
  RoleListQuery,
  RoleListResponse,
} from '@domain/interfaces/role-service';
import type { IRoleRepository, PermissionAttributes } from '@domain/interfaces/role-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { IPermissionService } from './permission';

export class RoleService implements IRoleService {
  private readonly _roleRepo: IRoleRepository;
  private readonly _permissionService: IPermissionService;
  constructor(roleRepo: IRoleRepository, permissionService: IPermissionService) {
    this._roleRepo = roleRepo;
    this._permissionService = permissionService;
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
    const roleResult = await this._roleRepo.getRoleById(tenantId, roleId);
    if (!roleResult) return null;
    let permissions: PermissionAttributes[] = [];
    if (opts && opts.includePermissions === true) {
      permissions = await this._permissionService.getPermissionsByRoleId(roleId);
    }
    return { role: roleResult.role, permissions };
  }

  async getRolesPaginated(query: RoleListQuery): Promise<RoleListResponse> {
    return this._roleRepo.getRolesPaginated(query);
  }
}
