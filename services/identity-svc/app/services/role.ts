import type { IRoleService } from '@domain/interfaces/role-service';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

export class RoleService implements IRoleService {
  constructor(private readonly roleRepo: IRoleRepository) { }

  async getRolesByTenantId(tenantId: string) {
    return this.roleRepo.getRolesByTenant(new UUID(tenantId));
  }
}
