// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IOauth2Repository } from '@domain/interfaces';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UserListQuery,
  UserListResponse,
} from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ForbiddenError, NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import type { UserListQueryData } from '@domain/interfaces/user-repo';
import { validatePagination, validateUUIDs } from '@intterra/http/utils/utils';

export class UserService implements IUserService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly externalAuthRepository: IOauth2Repository,
  ) {}

  async createUser(payload: CreateUserPayload): Promise<User> {
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId =>
        this.roleRepo.getById(new UUID(roleId)),
      );
      const roleResults = await Promise.all(rolePromises);

      // Check for missing roles
      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index]);
        } else {
          roles.push(role);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // Fetch groups if groupIds are provided
    const groups: Group[] = [];
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId =>
        this.groupRepo.getById(new UUID(groupId)),
      );
      const groupResults = await Promise.all(groupPromises);

      // Check for missing groups
      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index]);
        } else {
          groups.push(group);
        }
      });

      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    const externalAuthUser = await this.externalAuthRepository.createAuthExternalUser({
      email: payload.email,
      password: payload.password,
      firstName: payload.firstName,
      lastName: payload.lastName,
    });

    // CREATE entity in domain layer using the authId from external auth
    const user = User.create(
      {
        authId: new UUID(externalAuthUser.authId),
        tenantId: new UUID(payload.tenantId),
        firstName: payload.firstName,
        middleName: payload.middleName ?? null,
        lastName: payload.lastName,
        email: payload.email,
        username: payload.username,
        ...(payload.phoneNumber != null && { phoneNumber: payload.phoneNumber }),
        isActive: payload.isActive,
      },
      roles,
      new UUID(payload.createdBy),
      new UUID(payload.createdBy),
    );

    // Assign groups if any
    if (groups.length > 0) {
      user.setGroups(groups);
    }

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

  async updateUser(id: string, payload: UpdateUserPayload): Promise<User> {
    const uuid = new UUID(id);

    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId =>
        this.roleRepo.getById(new UUID(roleId)),
      );
      const roleResults = await Promise.all(rolePromises);

      // Check for missing roles
      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index]);
        } else {
          roles.push(role);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // Fetch groups if groupIds are provided
    const groups: Group[] = [];
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId =>
        this.groupRepo.getById(new UUID(groupId)),
      );
      const groupResults = await Promise.all(groupPromises);

      // Check for missing groups
      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index]);
        } else {
          groups.push(group);
        }
      });
      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    // UPDATE entity using domain methods
    if (payload.firstName != null || payload.lastName != null || payload.middleName !== undefined) {
      existingUser.updateName(
        payload.firstName ?? existingUser.attributes.firstName,
        payload.middleName !== undefined ? payload.middleName : existingUser.attributes.middleName,
        payload.lastName ?? existingUser.attributes.lastName,
        new UUID(payload.updatedBy),
      );
    }

    if (payload.phoneNumber != null) {
      existingUser.updatePhoneNumber(payload.phoneNumber, new UUID(payload.updatedBy));
    }

    if (payload?.isActive !== undefined) {
      if (payload.isActive) {
        existingUser.activate(new UUID(payload.updatedBy));
      } else {
        existingUser.deactivate(new UUID(payload.updatedBy));
      }
    }

    if (payload.groupIds !== undefined) {
      existingUser.setGroups(groups);
    }

    if (payload.roleIds !== undefined) {
      existingUser.setRoles(roles);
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

  async getUsers(query: UserListQuery): Promise<UserListResponse> {
    // Validate pagination parameters
    validatePagination(query.pagination);

    // Validate role and group IDs if provided
    if (query.filters?.roleIds && query.filters.roleIds.length > 0) {
      validateUUIDs(query.filters.roleIds, 'role');
    }

    if (query.filters?.groupIds && query.filters.groupIds.length > 0) {
      validateUUIDs(query.filters.groupIds, 'group');
    }

    const repositoryQuery: UserListQueryData = {
      tenantId: query.tenantId,
      ...(query.filters && { filters: query.filters }),
      ...(query.sort && { sort: query.sort }),
      ...(query.pagination && { pagination: query.pagination }),
    };

    const repositoryResult = await this.userRepo.getUsers(repositoryQuery);

    return {
      users: repositoryResult.users.map(user => ({
        id: user.id,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        ...(user.phoneNumber != null && { phoneNumber: user.phoneNumber }),
        status: user.status,
        isActive: user.isActive,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        roles: user.roles,
        groups: user.groups,
      })),
      pagination: {
        total: repositoryResult.pagination.total,
        page: repositoryResult.pagination.page,
        limit: repositoryResult.pagination.limit,
      },
    };
  }

  async deleteUser(id: string, actorId: string): Promise<User> {
    const uuid = new UUID(id);
    const actorUuid = new UUID(actorId);

    const existingUser = await this.userRepo.getById(uuid);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id} not found`);
    }

    // Here you might want to add additional checks, e.g., prevent deleting oneself
    if (existingUser.id.equals(actorUuid)) {
      throw new ForbiddenError('Users cannot delete themselves');
    }

    const randomString = Math.floor(1000 + Math.random() * 9000).toString();

    existingUser.updateEmail(`deleted_${randomString}_${existingUser.attributes.email}`, actorUuid);
    existingUser.updateUsername(
      `deleted_${randomString}_${existingUser.attributes.username}`,
      actorUuid,
    );
    existingUser.deactivate(actorUuid);

    await this.externalAuthRepository.updateAuthExternalUserEmail(
      existingUser.attributes.authId,
      `deleted_${randomString}_${existingUser.attributes.email}`,
    );

    return await this.userRepo.save(existingUser);
  }
}
