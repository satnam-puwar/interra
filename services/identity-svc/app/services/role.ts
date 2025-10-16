import type {
  IRoleService,
  RoleListQuery,
  RoleListResponse,
} from '@domain/interfaces/role-service';
import type { IRoleRepository, PermissionAttributes } from '@domain/interfaces/role-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { IPermissionService } from './permission';
import { SERVICE_NAME } from 'service-name';

export class RoleService implements IRoleService {
  private readonly _roleRepo: IRoleRepository;
  private readonly _permissionService: IPermissionService;
  constructor(
    roleRepo: IRoleRepository,
    permissionService: IPermissionService,
    private readonly authz: IAuthorizationService,
  ) {
    this._roleRepo = roleRepo;
    this._permissionService = permissionService;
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

  async getRolesPaginated(query: RoleListQuery, principal?: Principal): Promise<RoleListResponse> {
    if (principal) {
      await this.authz.enforceOrThrow(principal, 'get-roles:read', {
        kind: 'get-roles',
        id: principal.userId.attributes.value,
        service: SERVICE_NAME,
        uri: `user/${principal.userId.attributes.value}/roles/`,
      });
    }

    // Normalize pagination at service layer
    const pageInput = Number(query.page);
    const page = Number.isFinite(pageInput) && pageInput > 0 ? Math.floor(pageInput) : 1;
    const limitInput = Number(query.limit);
    // Clamp limit to a reasonable max (align with route schema 100 if applicable)
    const coercedLimit =
      Number.isFinite(limitInput) && limitInput > 0 ? Math.floor(limitInput) : 20;
    const limit = Math.min(coercedLimit, 100);

    return this._roleRepo.getRolesPaginated({
      ...query,
      page,
      limit,
    });
  }
}
