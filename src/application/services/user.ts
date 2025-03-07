import type { User } from '@intterra/domain/entities';
import type { UserRepository } from '@intterra/domain/interfaces';

interface IUserService {
  createUser(user: User): Promise<User>;
  getUserById(id: string): Promise<User | null>;
  getAllUsers(): Promise<User[]>;
}

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: string): Promise<User | null> {
    return this.userRepo.getById(id);
  }

  async getAllUsers(): Promise<User[]> {
    return this.userRepo.getAll();
  }

  async createUser(user: User): Promise<User> {
    const newUser = await this.userRepo.add(user);

    return newUser;
  }
}