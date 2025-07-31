// domain/interfaces/user-service.ts

import type { User } from '@domain/entities/user';

export interface CreateUserPayload {
  authId: string;
  tenantId: string;
  firstName: string;
  middleName?: string | null;
  password: string;
  lastName: string;
  email: string;
  username: string;
  mfaName?: string | null;
  mfaEnabled?: boolean;
  isSystemApplicationUser: boolean;
  isActive: boolean;
  createdBy: string;
}

export type UpdateUserPayload = Partial<Omit<CreateUserPayload, 'authId' | 'email' | 'username' | 'tenantId'>>;

export interface IUserService {
  createUser(payload: CreateUserPayload): Promise<User>;

  getUserById(id: string): Promise<User | null>;

  getUserByEmail(email: string): Promise<User | null>;

  updateUser(id: string, updates: UpdateUserPayload): Promise<User>;

  activateUser(id: string): Promise<User>;

  deactivateUser(id: string): Promise<User>;

  createUserWithRolesAndGroups(payload: CreateUserPayload): Promise<User>;

}
