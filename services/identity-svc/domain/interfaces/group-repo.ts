// import type { GroupMemberDto } from '@app/dtos/group';
import type { Group } from '@domain/entities/group';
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
  ): Promise<{ members: Array<{ userId: string; groupId: string }>; total: number }>;

  addUsersToGroup(groupId: string, userIds: string[]): Promise<void>;

  removeUserFromGroup(groupId: string, userId: string): Promise<void>;
}
