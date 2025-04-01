import type { UserRepository } from '@intterra/domain/interfaces';
import type { UserDTO } from '../dtos';
import { UUID } from '@intterra/shared-domain/value-objects';

interface CreateUserPayload {
  email: string;
}

export interface IUserService {
  createUser(user: CreateUserPayload): Promise<UserDTO>;
  getUserById(id: string): Promise<UserDTO | null>;
  getAllUsers(): Promise<UserDTO[]>;
}

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: string): Promise<UserDTO | null> {
    const uuid = new UUID(id);
    const user = await this.userRepo.getById(uuid);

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

  async createUser(user: CreateUserPayload): Promise<UserDTO> {
    const newUser = await this.userRepo.add(user);

    return {
      id: newUser.id.attributes.value,
      email: newUser.email,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt
    };
  }
}