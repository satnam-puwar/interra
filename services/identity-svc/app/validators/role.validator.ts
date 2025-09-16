import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

export class RoleValidator {
  constructor(private readonly roleRepo: IRoleRepository) {}

  async validateRoleIds(roleIds?: UUID[], tenantId?: UUID): Promise<void> {
    if (!roleIds || roleIds.length === 0) {
      return;
    }

    if (!tenantId) {
      throw new NotFoundError('TenantId is required for role validation');
    }

    const rolePromises = roleIds.map(async roleId => this.roleRepo.getRoleById(tenantId, roleId));
    const roleResults = await Promise.all(rolePromises);

    const missingRoleIds: string[] = [];
    roleResults.forEach((role, index) => {
      if (!role) {
        missingRoleIds.push(roleIds[index].attributes.value);
      }
    });

    if (missingRoleIds.length > 0) {
      throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
    }
  }
}
