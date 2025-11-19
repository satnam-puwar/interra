import type { Group } from '@domain/entities';

export interface CreateGroupRequestDTO {
  name: string;
  description?: string | null;
}

export interface UpdateGroupRequestDTO {
  name?: string;
  description?: string | null;
  roleIds?: string[];
}

export interface GroupRoleDTO {
  id: string;
  name: string;
  description: string | null;
}

export interface GroupDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    name: string;
    description: string | null;
    tenantId: string;
    isActive: boolean;
    roles: GroupRoleDTO[];
  };
}
export interface GroupMemberDto {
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

export interface GroupMembersResponse {
  groupId: string;
  groupName: string;
  members: GroupMemberDto[];
  total: number;
  page: number;
  pageSize: number;
}

export function transformGroupToDTO(group: Group): GroupDTO {
  return {
    id: group.id.attributes.value,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
    createdBy: group.createdBy.attributes.value,
    updatedBy: group.updatedBy.attributes.value,
    attributes: {
      name: group.attributes.name,
      description: group.attributes.description ?? null,
      isActive: group.attributes.isActive ?? true,
      tenantId: group.attributes.tenantId.attributes.value,
      roles: group.getRoles().map(role => ({
        id: role.id.attributes.value,
        name: role.name,
        description: role.description,
      })),
    },
  };
}

export interface GroupMembersDTO {
  members: GroupMemberDto[];
  total: number;
  page: number;
  pageSize: number;
}
