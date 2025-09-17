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
    groupId: UUID,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ members: GroupMemberDto[]; total: number }>;
  getGroupByIdAndTenant(groupId: UUID, tenantId: UUID): Promise<Group | null>;
  addUsersToGroup(principal: Principal, group: Group, userIds: UUID[]): Promise<void>;
  validateUsersExistAndBelongToTenant(userIds: UUID[], tenantId: UUID): Promise<string[] | boolean>;
  isUserMemberOfGroup(groupId: UUID, userId: UUID): Promise<boolean>;
  removeUserFromGroup(groupId: UUID, userId: UUID): Promise<void>;
  // getNonGroupMembers(
  //   groupId: UUID,
  //   userId: UUID,
  //   tenantId: UUID,
  //   search?: string,
  //   page?: number,
  //   pageSize?: number,
  // ): Promise<{ members: GroupMemberDto[]; total: number }>;
}
