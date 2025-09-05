import type { GroupMemberDto } from '@app/dtos/group';
import type { Group } from '@domain/entities/group';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IGroupRepository {
  save(group: Group): Promise<Group>;
  getByName(name: string, tenantId: UUID): Promise<Group | null>;
  getById(id: UUID): Promise<Group | null>;
  getByTenantId(tenantId: UUID): Promise<Group[]>;
  getGroupMembers(
    groupId: string,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ members: GroupMemberDto[]; total: number }>;
  isGroupExistsInTenant(groupId: UUID, tenantId: UUID): Promise<Group | null>;
  addUsersToGroup(principle: Principal, group: Group, userIds: string[]): Promise<void>;
  validateUsersExistAndBelongToTenant(
    userIds: string[],
    tenantId: UUID,
  ): Promise<string[] | boolean>;
  isUserGroupMapExists(groupId: string, userId: string): Promise<boolean>;
  removeUserFromGroup(groupId: string, userId: string): Promise<void>;
}
