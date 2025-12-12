// domain/interfaces/user-repo.ts

import type { User } from '@domain/entities/user';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type Status = 'active' | 'suspended' | 'disabled';
export type SortDir = 'asc' | 'desc';
export type UserSortColumn =
  | 'username'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phoneNumber'
  | 'createdAt'
  | 'updatedAt'
  | 'isActive';

export interface UserListFilter {
  status?: Status[];
  roleIds?: string[];
  groupIds?: string[];
  search?: string; // Search by username, name, or email
  notInGroup?: string; // Fetch users not in this group ID
  emails?: string[]; // Filter by list of emails
  usernames?: string[]; // Filter by list of usernames
}

export interface UserListSorts {
  field: UserSortColumn;
  direction: SortDir;
}

export interface UserListPaginations {
  page: number;
  limit: number;
}

export interface UserListQueryData {
  tenantId: UUID;
  filters?: UserListFilter;
  sort?: UserListSorts;
  pagination?: UserListPaginations;
}

export interface UserListItems {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  status: Status;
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

export interface UserListData {
  users: UserListItems[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface IUserRepository {
  save(user: User): Promise<User>;
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  delete(id: UUID): Promise<void>;
  getUsers(query: UserListQueryData): Promise<UserListData>;
  getUsersByIds(userIds: UUID[], tenantId: UUID): Promise<User[]>;
  savePasswordResetRequest(userId: UUID, initiatedBy: UUID, status: 'success' | 'failed'): Promise<void>;
  assignRolesToUser(userId: UUID, roleIds: UUID[]): Promise<void>;
  assignGroupsToUser(userId: UUID, groupIds: UUID[]): Promise<void>;
}
