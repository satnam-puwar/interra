import type { User } from '@domain/entities';

export interface CreateUserPayloadData {
  authId: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  password: string;
  email: string;
  username: string;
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
    isActive: boolean
    tenantId: string
  }
}

export function transformUserToDTO(user: User): UserDTO {
  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    updatedBy: user.createdBy.attributes.value,
    attributes: {
      authId: user.attributes.authId.attributes.value,
      firstName: user.attributes.firstName,
      middleName: user.attributes.middleName ?? null,
      lastName: user.attributes.lastName,
      email: user.attributes.email,
      username: user.attributes.username,
      isActive: user.attributes.isActive ?? false,
      tenantId: user.attributes.tenantId.attributes.value,
    },
  };
}
