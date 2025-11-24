import type { Role } from '@domain/entities/role';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { RoleListQuery, RoleListResponse } from './role-service';

export type PermissionAttributes = {
  id: UUID;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
};

export interface IRoleRepository {
  /** @deprecated Prefer tenant-scoped getRoleById to enforce tenant isolation. */
  getById(id: UUID): Promise<Role | null>;
  getByName(name: string): Promise<Role | null>;
  getRolesByNames(names: string[], tenantId: UUID): Promise<Role[]>;
  /**
   * Return the role by id only if it is accessible to the tenant:
   * - role belongs to a module enabled for the tenant, and
   * - role is active.
   */
  getRoleById(tenantId: UUID, roleId: UUID): Promise<{ role: Role } | null>;
  getRolesByIds(tenantId: UUID, roleIds: UUID[]): Promise<Role[]>;
  getRolesByModules(moduleIds: UUID[], tenantId: UUID): Promise<Role[]>;
  getRolesPaginated(query: RoleListQuery): Promise<RoleListResponse>;
}
