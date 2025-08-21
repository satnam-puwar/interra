import type { Role } from '@domain/entities/role';

export interface RoleDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    name: string;
    description: string | null;
    moduleId: string;
    isActive: boolean;
  };
}

export function transformRoleToDTO(role: Role): RoleDTO {
  return {
    id: role.id.attributes.value,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
    createdBy: role.createdBy.attributes.value,
    updatedBy: role.updatedBy.attributes.value,
    attributes: {
      name: role.attributes.name,
      description: role.attributes.description,
      moduleId: role.attributes.moduleId.attributes.value,
      isActive: role.attributes.isActive,
    },
  };
}
