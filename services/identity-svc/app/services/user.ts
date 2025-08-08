// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
// import type { IRoleRepository } from '@domain/interfaces/role-repo';

export class UserService implements IUserService {
  // private readonly roleRepository: IRoleRepository;
  constructor(private readonly userRepo: IUserRepository,
    //  roleRepo: IRoleRepository

  ) {
    // this.roleRepository = roleRepo;
  }

  async createUser(payload: CreateUserPayload): Promise<User> {
    // CREATE entity in domain layer
    const user = User.create(
      {
        authId: new UUID(payload.authId),
        tenantId: new UUID(payload.tenantId),
        firstName: payload.firstName,
        middleName: payload.middleName ?? null,
        lastName: payload.lastName,
        email: payload.email,
        username: payload.username,
        isActive: payload.isActive,
      },
      [],
      new UUID(payload.createdBy),
      new UUID(payload.createdBy)
    );

    // SAVE via repository
    return this.userRepo.save(user);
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

    // GET existing entity
    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    // UPDATE entity using domain methods
    if (updates.firstName != null || updates.lastName != null || updates.middleName !== undefined) {
      existingUser.updateName(
        updates.firstName ?? existingUser.attributes.firstName,
        updates.middleName !== undefined ? updates.middleName : existingUser.attributes.middleName,
        updates.lastName ?? existingUser.attributes.lastName,
        new UUID(updates.updatedBy)
      );
    }

    return this.userRepo.save(existingUser);
  }

  async setUserStatus(id: string, status: boolean, actorId: string): Promise<User> {
    const uuid = new UUID(id);
    const actorUuid = new UUID(actorId);

    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    // Use domain methods
    if (status) {
      existingUser.activate(actorUuid);
    } else {
      existingUser.deactivate(actorUuid);
    }

    return this.userRepo.save(existingUser);
  }

  //  assign role to existing user will so in next task
  // async assignRoleToUser(userId: string, roleName: string, actorId: string): Promise<User> {

  //   const user = await this.userRepo.getById(new UUID(userId));
  //   if (!user) throw new NotFoundError(`User with ID ${userId} not found`);
  //   const role = await this.roleRepository.getByName(roleName);
  //   if (!role) throw new NotFoundError(`Role '${roleName}' not found`);

  //   user.assignRole(role);
  //   user.updatedBy = new UUID(actorId);

  //   return this.userRepo.save(user);
  // }
}
