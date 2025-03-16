import { User } from '@intterra/domain/entities';
import type { UUID } from '@intterra/domain/value-objects';
import type { UserRepository } from '@intterra/infrastructure/repositories';

interface CreateUserPayload {
  name: string;
  email: string;
}

interface IUserService {
  createUser(user: CreateUserPayload): Promise<User>;
  getUserById(id: UUID): Promise<User | null>;
  getAllUsers(): Promise<User[]>;
}

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: UUID): Promise<User | null> {
    return this.userRepo.getById(id);
  }

  async getAllUsers(): Promise<User[]> {
    return this.userRepo.getAll();
  }

  async createUser(user: CreateUserPayload): Promise<User> {
    const newUser = await this.userRepo.add(new User(user));

    return newUser;
  }
}