import type { User } from '@domain/entities';

export interface CreateUserPayloadData {
  authId: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  password: string;
  email: string;
  username: string;
  phoneNumber: string;
  isActive?: boolean;
  createdBy: string;
  tenantId: string;
}

export interface UserDTO {
  id: string
  createdAt: string
  updatedAt: string
  createdBy: string
  updatedBy: string
  attributes: {
    authId: string
    firstName: string
    middleName: string | null
    lastName: string
    email: string
    username: string
    phoneNumber: string
    isActive: boolean
    tenantId: string
  }
  roles: {
    id: string
    name: string
    description: string | null
  }[]
  groups: {
    id: string
    name: string
    description: string | null
  }[]
}

export function transformUserToDTO(user: User): UserDTO {
  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    updatedBy: user.updatedBy.attributes.value,
    attributes: {
      authId: user.attributes.authId.attributes.value,
      firstName: user.attributes.firstName,
      middleName: user.attributes.middleName ?? null,
      lastName: user.attributes.lastName,
      email: user.attributes.email,
      username: user.attributes.username,
      phoneNumber: user.attributes.phoneNumber,
      isActive: user.attributes.isActive ?? false,
      tenantId: user.attributes.tenantId.attributes.value,
    },
    roles: user.roles.map(role => ({
      id: role.id.attributes.value,
      name: role.attributes.name,
      description: role.attributes.description ?? null
    })),
    groups: user.groups.map(group => ({
      id: group.id.attributes.value,
      name: group.attributes.name,
      description: group.attributes.description ?? null
    }))
  };
}
