import type { User } from '../entities/user';

export interface UserRepository {
  add(user: User): Promise<User>;
  getAll(): Promise<User[]>;
  getById(id: string): Promise<User | null>;
}