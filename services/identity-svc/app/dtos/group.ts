import type { Group } from '@domain/entities';

export interface CreateGroupRequestDTO {
  name: string;
  description?: string | null;
}

export interface UpdateGroupRequestDTO {
  name?: string;
  description?: string | null;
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
  };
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
    },
  };
}

export interface GroupRoleDTO {
  id: string;
  attributes: {
    name: string;
  };
}
export function transformGroupRoleDTO(role: { id: string; name: string }): GroupRoleDTO {
  return {
    id: role.id,
    attributes: {
      name: role.name,
    },
  };
}
