// domain/interfaces/user-service.ts

import type { User } from '@domain/entities/user';

export interface CreateUserPayload {
  authId: string;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  email: string;
  username: string;
  mfaName?: string | null;
  mfaEnable?: boolean;
  isSystemApplicationUser?: boolean;
  isActive?: boolean;
  createdBy: string | null;
}

export type UpdateUserPayload = Partial<Omit<CreateUserPayload, 'authId' | 'email' | 'username'>>;

export interface IUserService {
  createUser(payload: CreateUserPayload): Promise<User>;

  getUserById(id: string): Promise<User | null>;

  getUserByEmail(email: string): Promise<User | null>;

  updateUserById(id: string, updates: UpdateUserPayload): Promise<User>;

  activateUser(id: string): Promise<User>;

  deactivateUser(id: string): Promise<User>;

  createUserWithRolesAndGroups(payload: CreateUserPayload): Promise<User>;

}
