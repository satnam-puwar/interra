import type { User } from '@intterra/domain/entities';
import type { UserRepository } from '@intterra/domain/interfaces';
import type { UUID } from '@intterra/domain/value-objects';
import type { UserDTO } from '../dtos';

interface CreateUserPayload {
  email: string;
}

export interface IUserService {
  createUser(user: CreateUserPayload): Promise<User>;
  getUserById(id: UUID): Promise<UserDTO | null>;
  getAllUsers(): Promise<UserDTO[]>;
}

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: UUID): Promise<UserDTO | null> {
    const user = await this.userRepo.getById(id);
    return user ? {
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    } : null;
  }

  async getAllUsers(): Promise<UserDTO[]> {
    const users = await this.userRepo.getAll();
    return users.map(user => ({
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    }));
  }

  async createUser(user: CreateUserPayload): Promise<User> {
    const newUser = await this.userRepo.add(user);

    return newUser;
  }
}