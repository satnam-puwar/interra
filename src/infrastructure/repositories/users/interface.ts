import type { User } from '@intterra/domain/entities';
import type { UUID } from '@intterra/domain/value-objects';


export interface UserRepository {
  add(user: User): Promise<User>;
  getAll(): Promise<User[]>;
  getById(id: UUID): Promise<User | null>;
}