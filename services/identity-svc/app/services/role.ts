import type { IRoleService } from '@domain/interfaces/role-service';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities';

export class RoleService implements IRoleService {
  private readonly _roleRepo: IRoleRepository;
  constructor(roleRepo: IRoleRepository) {
    this._roleRepo = roleRepo;
  }

  async getRolesByTenantId(tenantId: string): Promise<Role[]> {
    return this._roleRepo.getRolesByTenant(new UUID(tenantId));
  }

  async getRoleById(tenantId: string, id: string): Promise<Role | null> {
    return this._roleRepo.getRoleById(new UUID(tenantId), new UUID(id));
  }
}
