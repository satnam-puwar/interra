import type { Role } from '@domain/entities/role';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IRoleRepository {
  getById(id: UUID): Promise<Role | null>;
  getByName(name: string): Promise<Role | null>;
  getRolesByNames(names: string[], tenantId: UUID): Promise<Role[]>;
  /**
   * Return all active roles available to a tenant via enabled (active) tenant modules.
   */
  getRolesByTenant(tenantId: UUID): Promise<Role[]>;
  getRoleById(tenantId: UUID, id: UUID): Promise<Role | null>;
}
