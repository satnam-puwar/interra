// domain/interfaces/user-service.ts

import type { User } from '@domain/entities/user';

export type UserStatus = 'active' | 'suspended' | 'disabled';
export type SortDirection = 'asc' | 'desc';
export type UserSortField = 'username' | 'firstName' | 'lastName' | 'email' | 'phoneNumber' | 'createdAt' | 'updatedAt' | 'isActive';

export interface UserListFilters {
  status?: UserStatus[];
  roleIds?: string[];
  groupIds?: string[];
  search?: string; // Search by username, name, or email
}

export interface UserListSort {
  field: UserSortField;
  direction: SortDirection;
}

export interface UserListPagination {
  page: number;
  limit: number;
}

export interface UserListQuery {
  tenantId: string;
  filters?: UserListFilters;
  sort?: UserListSort;
  pagination?: UserListPagination;
}

export interface UserListItem {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  status: UserStatus;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  roles: {
    id: string;
    name: string;
    description: string | null;
    source: 'direct' | 'group'; // Whether role is assigned directly or inherited via group
    groupName?: string; // If source is 'group', which group it comes from
  }[];
  groups: {
    id: string;
    name: string;
    description: string | null;
  }[];
}

export interface UserListResponse {
  users: UserListItem[];
  pagination: {
    total: number;
    // page: number;
    // limit: number;
    // totalPages: number;
    // hasNext: boolean;
    // hasPrevious: boolean;
  };
}

export interface CreateUserPayload {
  authId: string;
  tenantId: string;
  firstName: string;
  middleName?: string | null;
  password: string;
  lastName: string;
  email: string;
  username: string;
  phoneNumber?: string | null;
  isActive: boolean;
  createdBy: string;
  updatedBy: string;
  roleIds?: string[];
  groupIds?: string[];
}

export type UpdateUserPayload = Partial<Omit<CreateUserPayload, 'authId' | 'email' | 'username' | 'tenantId'>>;

export interface IUserService {
  createUser(payload: CreateUserPayload): Promise<User>;
  getUserById(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  updateUser(id: string, updates: UpdateUserPayload): Promise<User>;
  setUserStatus(id: string, status: boolean, actorId: string): Promise<User>;
  getUsers(query: UserListQuery): Promise<UserListResponse>;
}
