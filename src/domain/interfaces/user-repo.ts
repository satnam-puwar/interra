import type { User, UserAttributes } from '../entities';
import type { UUID } from '../value-objects';

export interface UserRepository {
  add(user: UserAttributes): Promise<User>;
  getAll(): Promise<User[]>;
  getById(id: UUID): Promise<User | null>;
}