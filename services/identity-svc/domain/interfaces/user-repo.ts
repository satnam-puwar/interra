// domain/interfaces/user-repo.ts

import type { User } from '@domain/entities/user';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { UserListQuery, UserListResponse } from './user-service';

export interface IUserRepository {
  save(user: User): Promise<User>;
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  delete(id: UUID): Promise<void>;
  getUserList(query: UserListQuery): Promise<UserListResponse>;
}
