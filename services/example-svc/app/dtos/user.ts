import type { User } from '@domain/entities';

export interface UserDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  attributes: {
    email: string;
  }
}

export function transformUserToDTO(user: User): UserDTO {
  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    attributes: {
      email: user.attributes.email,
    },
  };
}
