import type { User } from '@intterra/domain/entities';
import type { UserRepository } from '@intterra/domain/interfaces';
import type { UUID } from '@intterra/domain/value-objects';

interface CreateUserPayload {
  email: string;
}

export interface IUserService {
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
    const newUser = await this.userRepo.add(user);

    return newUser;
  }
}