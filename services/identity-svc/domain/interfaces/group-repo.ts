import type { Group } from '@domain/entities/group';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

// Domain-level projection of role information for groups
export interface RoleInfo {
  id: UUID;
  name: string;
  description: string | null;
}

// Domain-level projection of a group member (independent from application DTOs)
export interface GroupMemberRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
}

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
  ): Promise<{ members: GroupMemberRecord[]; total: number }>;
  getGroupByIdAndTenant(groupId: UUID, tenantId: UUID): Promise<Group | null>;
  addUsersToGroup(principal: Principal, group: Group, userIds: UUID[]): Promise<void>;
  validateUsersExistAndBelongToTenant(userIds: UUID[], tenantId: UUID): Promise<string[] | boolean>;
  isUserMemberOfGroup(groupId: UUID, userId: UUID): Promise<boolean>;
  removeUserFromGroup(groupId: UUID, userId: UUID): Promise<void>;
}
