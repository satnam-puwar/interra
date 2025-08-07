import type { Role } from '@domain/entities/role';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IRoleRepository {
  getById(id: UUID): Promise<Role | null>;
  getByName(name: string): Promise<Role | null>;
  getAdminRolesByTenant(tenantId: UUID): Promise<Role[]>;
  getRolesByNames(names: string[], tenantId: UUID): Promise<Role[]>;
}