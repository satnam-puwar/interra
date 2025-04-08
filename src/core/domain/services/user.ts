import type { UserDTO } from '../dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { User } from '@domain/entities';
import type { UserRepository } from '@domain/interfaces';

interface CreateUserPayload {
  email: string;
}

type CreateOrUpdateUserPayload = CreateUserPayload;

interface UpdateUserPayload {
  email?: string;
}

export interface IUserService {
  getUserById(id: string): Promise<UserDTO | null>;
  getAllUsers(): Promise<UserDTO[]>;
  createUser(user: CreateUserPayload): Promise<UserDTO>;
  updateUser(id: string, userData: UpdateUserPayload): Promise<UserDTO>;
  upsertUser(id: string, userData: CreateOrUpdateUserPayload): Promise<UserDTO>;
  deleteUser(id: string): Promise<void>;
}

export class UserService implements IUserService {
  private readonly userRepo: UserRepository;

  constructor(userRepo: UserRepository) {
    this.userRepo = userRepo;
  }

  async getUserById(id: string): Promise<UserDTO | null> {
    const uuid = new UUID(id);
    const user = await this.userRepo.getById(uuid);

    if (user === null) return null;

    return {
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    };
  }

  async getAllUsers(): Promise<UserDTO[]> {
    const users = await this.userRepo.getAll();
    return users.map((user: User) => ({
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

  async updateUser(id: string, userData: UpdateUserPayload): Promise<UserDTO> {
    const uuid = new UUID(id);
    const updatedUser = await this.userRepo.update(uuid, userData);

    return {
      id: updatedUser.id.attributes.value,
      email: updatedUser.email,
      createdAt: updatedUser.createdAt,
      updatedAt: updatedUser.updatedAt
    };
  }

  async upsertUser(id: string, userData: CreateOrUpdateUserPayload): Promise<UserDTO> {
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