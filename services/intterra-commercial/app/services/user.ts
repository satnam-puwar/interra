// application/services/user-service.ts

import type { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';

export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository) { }

  async createUser(payload: CreateUserPayload): Promise<User> {
    return this.userRepo.add({
      ...payload,
      authId: new UUID(payload.authId),
      tenantId: new UUID(payload.tenantId),
    });
  }

  async getUserById(id: string): Promise<User | null> {
    const uuid = new UUID(id);
    return this.userRepo.getById(uuid);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepo.getByEmail(email);
  }

  async updateUser(id: string, updates: UpdateUserPayload): Promise<User> {
    const uuid = new UUID(id);
    return this.userRepo.update(uuid, updates);
  }

  async activateUser(id: string): Promise<User> {
    const uuid = new UUID(id);

    return this.userRepo.update(uuid, { isActive: true });
  }

  async deactivateUser(id: string): Promise<User> {
    const uuid = new UUID(id);

    return this.userRepo.update(uuid, { isActive: false });
  }
}
