import { UUID } from '@intterra/shared-domain/value-objects';
import type { User } from '@domain/entities';
import type { CreateOrUpdateUserPayload, CreateUserPayload, IUserService, UpdateUserPayload, UserRepository } from '@domain/interfaces';

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: string): Promise<User | null> {
    const uuid = new UUID(id);
    const user = await this.userRepo.getById(uuid);

    return user;
  }

  async getAllUsers(): Promise<User[]> {
    const users = await this.userRepo.getAll();
    return users;
  }

  async createUser(user: CreateUserPayload): Promise<User> {
    const newUser = await this.userRepo.add(user);
    return newUser;
  }

  async updateUser(id: string, userData: UpdateUserPayload): Promise<User> {
    const uuid = new UUID(id);
    const updatedUser = await this.userRepo.update(uuid, userData);
    return updatedUser;
  }

  async upsertUser(id: string, userData: CreateOrUpdateUserPayload): Promise<User> {
    const uuid = new UUID(id);
    const user = await this.userRepo.getById(uuid);

    if (user === null) return this.createUser(userData);

    return this.updateUser(id, userData);
  }

  async deleteUser(id: string): Promise<void> {
    const uuid = new UUID(id);
    await this.userRepo.delete(uuid);
  }
}