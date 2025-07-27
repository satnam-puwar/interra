// application/services/user-service.ts

import type { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import { CommonError } from '@intterra/errors';

export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository) {}

  async createUser(payload: CreateUserPayload): Promise<User> {
    return this.userRepo.add(payload);
  }

  async getUserById(id: string): Promise<User | null> {
    return this.userRepo.getById(id);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepo.getByEmail(email);
  }

  async updateUserById(id: string, updates: UpdateUserPayload): Promise<User> {
    return this.userRepo.updateById(id, updates);
  }

  async activateUser(id: string): Promise<User> {
    const user = await this.userRepo.getById(id);
    if (!user) throw new CommonError(`UserId not found`, 404);

    user.activate();
    return this.userRepo.updateById(id, { isActive: true });
  }

  async deactivateUser(id: string): Promise<User> {
    const user = await this.userRepo.getById(id);
    if (!user) throw new CommonError(`UserId not found`, 404);

    user.deactivate();
    return this.userRepo.updateById(id, { isActive: false });
  }
}
