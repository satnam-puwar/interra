// domain/interfaces/user-repo.ts

import type { User, UserAttributes } from '@domain/entities/user';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type AddUserRequest = UserAttributes & {
  createdBy: UUID;
  updatedBy: UUID;
};

export interface IUserRepository {
  add(user: AddUserRequest): Promise<User>;
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  update(id: UUID, updates: Partial<UserAttributes>): Promise<User>;
  addAgencyAdmin(userId:UUID, tenantId:UUID, createdBy:UUID): Promise<void>;
}
