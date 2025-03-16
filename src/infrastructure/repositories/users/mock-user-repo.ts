import type { User } from '@intterra/domain/entities';
import type { UserRepository } from './interface';
import type { UUID } from '@intterra/domain/value-objects';

export class MockUserRepository implements UserRepository {
  private readonly users: User[] = [];

  async add(user: User): Promise<User> {
    this.users.push(user);
    return Promise.resolve(user);
  }

  async getAll(): Promise<User[]> {
    return Promise.resolve(this.users);
  }

  async getById(id: UUID): Promise<User | null> {
    return Promise.resolve(this.users.find((user) => user.id === id) ?? null);
  }
}