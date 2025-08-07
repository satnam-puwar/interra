import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from '@domain/entities/role';

export interface IUserRoleRepository {
  saveUserRoles(userId: UUID, roles: Role[], createdBy: UUID): Promise<void>;
  getUserRoles(userId: UUID): Promise<Role[]>;
  removeUserRoles(userId: UUID, roleIds: UUID[], updatedBy: UUID): Promise<void>;
}