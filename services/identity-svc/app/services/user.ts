// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UserListQuery,
  UserListResponse
} from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import type { IEmailService } from '@domain/interfaces';

export class UserService implements IUserService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly emailService:IEmailService
  ) {}

  async createUser(payload: CreateUserPayload): Promise<User> {

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(new UUID(roleId)));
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
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(new UUID(groupId)));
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
        phoneNumber: payload.phoneNumber,
        isActive: payload.isActive,
      },
      roles,
      new UUID(payload.createdBy),
      new UUID(payload.createdBy)
    );

    // Assign groups if any
    if (groups.length > 0) {
      user.setGroups(groups);
    }
    const userSave = await this.userRepo.save(user);
    if (userSave !== null) {
      const emailPayload = {
        to: payload.email,
        subject: "Staff Registeration Success",
        templateName: "staff-registered"
      };
      await this.emailService.sendEmail(emailPayload);

    }

    // SAVE via repository
    return userSave;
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
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(new UUID(roleId)));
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
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(new UUID(groupId)));
      const groupResults = await Promise.all(groupPromises);

      console.log("groupResults", groupResults);

      // Check for missing groups
      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index]);
        } else {
          groups.push(group);
        }
      });
      console.log("missingGroupIds", missingGroupIds);
      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    // GET existing entity


    // UPDATE entity using domain methods
    if (payload.firstName != null || payload.lastName != null
      || payload.middleName !== undefined
      || payload.phoneNumber != null) {
      existingUser.updateName(
        payload.firstName ?? existingUser.attributes.firstName,
        payload.middleName !== undefined ? payload.middleName : existingUser.attributes.middleName,
        payload.lastName ?? existingUser.attributes.lastName,
        payload.phoneNumber ?? existingUser.attributes.phoneNumber,
        new UUID(payload.updatedBy)
      );
    }

    if (payload?.isActive !== undefined) {
      if (payload.isActive) {
        existingUser.activate(new UUID(payload.updatedBy));
      } else {
        existingUser.deactivate(new UUID(payload.updatedBy));
      }
    }

    if (groups.length > 0) {
      existingUser.setGroups(groups);
    }
    console.log("======================>", existingUser);
    // let data = {}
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

  async getUserList(query: UserListQuery): Promise<UserListResponse> {
    // Validate pagination parameters
    if (query.pagination) {
      if (query.pagination.page < 1) {
        query.pagination.page = 1;
      }
      if (query.pagination.limit < 1) {
        query.pagination.limit = 20;
      }
      if (query.pagination.limit > 100) {
        query.pagination.limit = 100; // Max limit for performance
      }
    }

    // Validate role and group IDs if provided
    if (query.filters?.roleIds && query.filters.roleIds.length > 0) {
      // Validate that role IDs are valid UUIDs and exist
      const invalidRoleIds = query.filters.roleIds.filter(id => {
        try {
          new UUID(id);
          return false;
        } catch {
          return true;
        }
      });

      if (invalidRoleIds.length > 0) {
        throw new Error(`Invalid role IDs: ${invalidRoleIds.join(', ')}`);
      }
    }

    if (query.filters?.groupIds && query.filters.groupIds.length > 0) {
      // Validate that group IDs are valid UUIDs and exist
      const invalidGroupIds = query.filters.groupIds.filter(id => {
        try {
          new UUID(id);
          return false;
        } catch {
          return true;
        }
      });

      if (invalidGroupIds.length > 0) {
        throw new Error(`Invalid group IDs: ${invalidGroupIds.join(', ')}`);
      }
    }

    // Delegate to repository
    return this.userRepo.getUserList(query);
  }

}
