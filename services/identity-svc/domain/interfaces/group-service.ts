// import type { GroupMemberDto } from '@app/dtos/group';
import type { Group } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GroupPayload {
  name: string;
  description?: string | null;
  tenantId: UUID;
  isActive: boolean;
}

export interface GroupUpdatePayload {
  name?: string;
  description?: string | null;
  roleIds?: string[];
}

export interface IGroupService {
  getGroupMembers(
    groupId: string,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<{
    members: Array<{ userId: string; groupId: string }>;
    total: number;
  }>;
  addUsersToGroup(groupId: string, userIds: string[]): Promise<void>;
  removeUserFromGroup(groupId: string, userId: string): Promise<void>;
  createGroup(payload: GroupPayload, principal: Principal): Promise<Group>;
  deleteGroup(id: UUID, principal: Principal): Promise<Group>;
  getGroupsByTenantId(tenantId: UUID, principal: Principal): Promise<Group[]>;
  getGroupById(id: UUID, principal: Principal): Promise<Group | null>;
  updateGroup(id: UUID, payload: GroupUpdatePayload, principal: Principal): Promise<Group>;
}
