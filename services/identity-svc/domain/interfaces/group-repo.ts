import type { Group } from '@domain/entities/group';
import type { UUID } from '@intterra/shared-domain/value-objects';
export interface GroupRole {
  id: string;
  name: string;
}

export interface IGroupRepository {
  save(group: Group): Promise<Group>;
  getByName(name: string, tenantId: UUID): Promise<Group | null>;
  getById(id: UUID): Promise<Group | null>;
  getByTenantId(tenantId: UUID): Promise<Group[]>;
  assignRolesToGroup(groupId: UUID, roleIds: UUID[], actorId: UUID): Promise<void>;
  removeRolesFromGroup(groupId: UUID): Promise<void>;
  getRolesByGroupId(groupId: UUID): Promise<GroupRole[]>;
}
