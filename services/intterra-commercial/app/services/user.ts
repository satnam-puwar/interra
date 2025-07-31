// application/services/user-service.ts

import type { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { CreateUserPayload, UpdateUserPayload } from '@domain/interfaces/user-service';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import type { CreateUserPayloadData } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';

export class UserService implements IUserService {
  constructor(private readonly userRepo: IUserRepository,
    private readonly externalAuthRepository: ExternalAuthRepository) { }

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

  async createUserWithRolesAndGroups(payload: CreateUserPayloadData): Promise<User> {
    const {
      tenantId: tenantIdStr,
      roleIds: roleIdStrs = []
    } = payload;
    const tenantId = new UUID(tenantIdStr);
    const roleIds = roleIdStrs.map(rid => new UUID(rid));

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
      firstName: payload.firstName,
      lastName: payload.lastName,
      middleName: payload.middleName ?? null,
      mfaEnabled: payload.mfaEnabled ?? false,
      mfaName: payload.mfaName ?? null,
      isActive: true,
      isSystemApplicationUser: false,
      authId: new UUID(externalauthUser.authId),
      tenantId: tenantId,
      createdBy: payload.createdBy
    });

    const createdUserId = createdUser.id;

    /**
     * TODO: We need to figure out how to handle db transactions.
     * If role assignment fails, we should rollback user creation.
     */
    await this.userRepo.userTenantAssign(createdUserId, tenantId, payload.createdBy);

    if (roleIds.length > 0) {
      await Promise.all(
        roleIds.map(async roleId =>
          this.userRepo.assignRole(
            createdUserId,
            tenantId,
            roleId,
            payload.createdBy
          )
        )
      );
    }

    return createdUser;
  }
}
