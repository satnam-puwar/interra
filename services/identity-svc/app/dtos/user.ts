import type { User } from '@domain/entities';
import type { UserListResponse, UserListItem } from '@domain/interfaces/user-service';

export interface CreateUserPayloadData {
  authId: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  password: string;
  email: string;
  username: string;
  phoneNumber?: string;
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
    phoneNumber?: string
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

export interface UserListDTO {
  id: string
  attributes: {
    firstName: string
    lastName: string
    email: string
    username: string
    phoneNumber?: string
    isActive: boolean
    status: string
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

}

export function transformUserToDTO(user: User): UserDTO {
  const attributes: UserDTO['attributes'] = {
    authId: user.attributes.authId.attributes.value,
    firstName: user.attributes.firstName,
    middleName: user.attributes.middleName ?? null,
    lastName: user.attributes.lastName,
    email: user.attributes.email,
    username: user.attributes.username,
    isActive: user.attributes.isActive ?? false,
    tenantId: user.attributes.tenantId.attributes.value,
  };

  if (user.attributes.phoneNumber != null) {
    attributes.phoneNumber = user.attributes.phoneNumber;
  }

  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    updatedBy: user.updatedBy.attributes.value,
    attributes,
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

export function transformUserListItemToDTO(userListItem: UserListItem): UserListDTO {
  const attributes: UserListDTO['attributes'] = {
    firstName: userListItem.firstName,
    lastName: userListItem.lastName,
    email: userListItem.email,
    username: userListItem.username,
    isActive: userListItem.isActive,
    status: userListItem.status,
    roles: userListItem.roles.map(role => ({
      id: role.id,
      name: role.name,
      description: role.description
    })),
    groups: userListItem.groups.map(group => ({
      id: group.id,
      name: group.name,
      description: group.description
    }))
  };

  if (userListItem.phoneNumber != null) {
    attributes.phoneNumber = userListItem.phoneNumber;
  }

  return {
    id: userListItem.id,
    attributes,
  };
}

// export function transformUserListToDTO(userListResponse: UserListResponse): { users: UserListDTO[],
//   pagination: { total: number } } {
//   return {
//     ...userListResponse,
//     users: userListResponse.users.map(user => transformUserListItemToDTO(user))
//   };
// }

// export function transformUserListToDTO(userListResponse: UserListResponse): {
//    users: UserListDTO[],
//     pagination: { total: number; page: number; limit: number }
//   } {
//    return {
//      ...userListResponse,
//      pagination: {
//        total: userListResponse.pagination.total,
//        page:  userListResponse.pagination.page,
//        limit: userListResponse.pagination.limit,
//      },
//    };
//   }

export function transformUserListToDTO(userListResponse: UserListResponse): {
  users: UserListDTO[],
  pagination: { total: number; page: number; limit: number }
} {
  return {
    users: userListResponse.users.map(user => transformUserListItemToDTO(user)),
    pagination: {
      total: userListResponse.pagination.total,
      page: userListResponse.pagination.page,
      limit: userListResponse.pagination.limit,
    },
  };
}