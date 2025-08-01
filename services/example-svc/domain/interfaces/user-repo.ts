import type { User, UserAttributes } from '../entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserRepository {
  add(user: UserAttributes): Promise<User>;
  getAll(): Promise<User[]>;
  getById(id: UUID): Promise<User | null>;
  update(id: UUID, user: Partial<UserAttributes>): Promise<User>;
  delete(id: UUID): Promise<void>;
}