// application/services/user-service.ts

import type { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import { CommonError } from '@intterra/errors';
import type { CreateUserPayloadData } from '@app/dtos';

export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository,
    private readonly externalAuthRepository: ExternalAuthRepository) {}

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

  async createUserWithRolesAndGroups(payload: CreateUserPayloadData): Promise<User> {
    const existing = await this.userRepo.getByEmail(payload.email);
    if (existing) {
      throw new CommonError('Email already exists', 409);
    }

    const usernameTaken = await this.userRepo.getByUserName(payload.username);
    if (usernameTaken) {
      throw new CommonError('Username already exists', 409);
    }

    // const  createdUserId;


    const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
      email: payload.email ?? '',
      password: payload.password ?? '',
      firstName: payload?.firstName ?? '',
      lastName: payload?.lastName ?? '',
    });

    // Remove 'if (payload)' since payload will always exist here
    const createdUser = await this.userRepo.add({
      email: payload.email,
      username: payload.username,
      firstName: payload.firstName ?? null,
      lastName: payload.lastName ?? null,
      middleName: payload.middleName ?? null,
      mfaEnable: payload.mfaEnable ?? false,
      mfaName: payload.mfaName ?? null,
      isActive: true,
      isSystemApplicationUser: false,
      authId: externalauthUser.authId,
      createdBy: payload.createdBy
    });

    const createdUserId = createdUser.id;

    await this.userRepo.userTenantAssign(createdUserId, payload.tenantId, payload.createdBy);

    if ((payload.roleIds ?? []).length > 0) {
      await Promise.all(
        payload.roleIds!.map(async roleId =>
          this.userRepo.userRoleAssign(
            createdUserId,
            payload.tenantId,
            roleId,
            payload.createdBy ?? ''
          )
        )
      );
    }



    return createdUser;
  }

}
