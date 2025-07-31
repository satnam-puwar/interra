// application/services/user-service.ts

import type { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import { CommonError } from '@intterra/errors';
import type { CreateUserPayloadData } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';

export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository,
    private readonly externalAuthRepository: ExternalAuthRepository) { }

  async createUser(payload: CreateUserPayload): Promise<User> {
    return this.userRepo.add(payload);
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
    return this.userRepo.updateById(uuid, updates);
  }

  async activateUser(id: string): Promise<User> {
    const uuid = new UUID(id);

    return this.userRepo.updateById(uuid, { isActive: true });
  }

  async deactivateUser(id: string): Promise<User> {
    const uuid = new UUID(id);

    return this.userRepo.updateById(uuid, { isActive: false });
  }

  async createUserWithRolesAndGroups(payload: CreateUserPayloadData): Promise<User> {
    const {
      createdBy: createdByStr,
      tenantId: tenantIdStr,
      roleIds: roleIdStrs = []
    } = payload;
    const createdBy = new UUID(createdByStr);
    const tenantId = new UUID(tenantIdStr);
    const roleIds = roleIdStrs.map(rid => new UUID(rid));

    // TODO: this should be throwing an error from the repository for duplicate unique fields
    const existing = await this.userRepo.getByEmail(payload.email);
    if (existing) {
      throw new CommonError('Email already exists', 409);
    }
    const usernameTaken = await this.userRepo.getByUserName(payload.username);
    if (usernameTaken) {
      throw new CommonError('Username already exists', 409);
    }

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
      createdBy
    });

    const createdUserId = createdUser.id;

    /**
     * TODO: We need to figure out how to handle db transactions.
     * If role assignment fails, we should rollback user creation.
     */
    await this.userRepo.userTenantAssign(createdUserId, tenantId, createdBy);

    if (roleIds.length > 0) {
      await Promise.all(
        roleIds.map(async roleId =>
          this.userRepo.userRoleAssign(
            createdUserId,
            tenantId,
            roleId,
            createdBy
          )
        )
      );
    }

    return createdUser;
  }
}
