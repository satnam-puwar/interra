import type { Group } from '@domain/entities';
import type { GroupMemberRecord } from './group-repo';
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

export interface GroupMembersResult {
  members: GroupMemberRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface IGroupService {
  getGroupMembers(
    principal: Principal,
    tenantId: UUID,
    groupId: UUID,
    search?: string,
    page?: number,
    pageSize?: number,
  ): Promise<GroupMembersResult>;
  addUsersToGroup(
    principal: Principal,
    tenantId: UUID,
    groupId: UUID,
    userIds: string[],
  ): Promise<void>;
  removeUserFromGroup(
    principal: Principal,
    tenantId: UUID,
    groupId: UUID,
    userId: UUID,
  ): Promise<void>;
  createGroup(payload: GroupPayload, principal: Principal): Promise<Group>;
  deleteGroup(id: UUID, principal: Principal): Promise<Group>;
  getGroupsByTenantId(tenantId: UUID, principal: Principal): Promise<Group[]>;
  getGroupById(id: UUID, principal: Principal): Promise<Group | null>;
  updateGroup(id: UUID, payload: GroupUpdatePayload, principal: Principal): Promise<Group>;
}
