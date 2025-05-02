import type { User } from '@domain/entities';

export interface CreateUserPayload {
  email: string;
}

export type CreateOrUpdateUserPayload = CreateUserPayload;

export interface UpdateUserPayload {
  email?: string;
}

export interface IUserService {
  getUserById(id: string): Promise<User | null>;
  getAllUsers(): Promise<User[]>;
  createUser(user: CreateUserPayload): Promise<User>;
  updateUser(id: string, userData: UpdateUserPayload): Promise<User>;
  upsertUser(id: string, userData: CreateOrUpdateUserPayload): Promise<User>;
  deleteUser(id: string): Promise<void>;
}