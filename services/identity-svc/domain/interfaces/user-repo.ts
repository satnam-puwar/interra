// domain/interfaces/user-repo.ts

import type { User } from '@domain/entities/user';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IUserRepository {
  save(user: User): Promise<User>; // Save entity (handles both insert and update)
  getById(id: UUID): Promise<User | null>;
  getByAuthId(id: UUID): Promise<User | null>;
  getByEmail(email: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
  delete(id: UUID): Promise<void>;
}
