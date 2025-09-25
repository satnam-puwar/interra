import type { Role } from '@domain/entities/role';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { RoleListQuery, RoleListResponse } from './role-service';

export type PermissionAttributes = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
};

export interface IRoleRepository {
  /** @deprecated Prefer tenant-scoped getRoleById to enforce tenant isolation. */
  getById(id: UUID): Promise<Role | null>;
  getByName(name: string): Promise<Role | null>;
  getRolesByNames(names: string[], tenantId: UUID): Promise<Role[]>;
  /**
   * Return all active roles available to a tenant via enabled (active) tenant modules.
   */
  getRolesByTenant(tenantId: UUID): Promise<Role[]>;
  /**
   * Return the role by id only if it is accessible to the tenant:
   * - role belongs to a module enabled for the tenant, and
   * - role is active.
   */
  getRoleById(tenantId: UUID, roleId: UUID): Promise<{ role: Role } | null>;
  getRolesPaginated(query: RoleListQuery): Promise<RoleListResponse>;
}
