// application/services/user-service.ts

import type { ServiceConfig } from '@src/config';
import { User } from '@domain/entities/user';
import type { IUserService } from '@domain/interfaces/user-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UserListQuery,
  UserListResponse,
  UnlockAccountRequest,
  UnlockAccountResponse,
} from '@domain/interfaces/user-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  BadValueError,
  NotFoundError,
  UniqueConstraintViolationError,
  UnprocessableEntityError,
} from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import type { UserListQueryData } from '@domain/interfaces/user-repo';
import { validatePagination, validateUUIDs } from '@intterra/http/utils/utils';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class UserService implements IUserService {
  constructor(
    private readonly config: ServiceConfig,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly externalAuthRepository: IOauth2Repository,
    private readonly authz: IAuthorizationService,
    private readonly tenantRepo: ITenantRepository,
  ) {}

  async createUser(payload: CreateUserPayload): Promise<User> {
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    // Check if user already exists by username
    const existingUsername = await this.userRepo.getByUsername(payload.username);
    if (existingUsername) {
      throw new UniqueConstraintViolationError(`User with username ${payload.username} already exists`);
    }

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

    // Get from DB or from external auth after setting up tenant
    const externalAuthTenantId = await this.tenantRepo.getById(payload.tenantId);

    if (externalAuthTenantId === null) {
      throw new NotFoundError(`Tenant not found in the system`);
    }

    if (externalAuthTenantId.attributes.externalAuthId === null) {
      throw new NotFoundError(`External Auth Tenant ID not found`);
    }

    let externalAuthUserId = null;
    let internalUserId = null;
    try {
      // Create user in external auth system
      const externalAuthUser = await this.externalAuthRepository.createAuthExternalUser({
        email: payload.email,
        password: payload.password,
        firstName: payload.firstName,
        lastName: payload.lastName,
        tenantId: externalAuthTenantId.attributes.externalAuthId,
      });
      externalAuthUserId = externalAuthUser.authId;

      // CREATE entity in domain layer using the authId from external auth
      const user = User.create(
        {
          authId: externalAuthUser.authId,
          tenantId: payload.tenantId,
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
      const savedUser = await this.userRepo.save(user);
      internalUserId = savedUser.id;

      return savedUser;
    } catch (error) {
      if (internalUserId === null && externalAuthUserId !== null) {
        await this.externalAuthRepository.deleteAuthExternalUser(externalAuthUserId);
      }
      throw error;
    }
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

    const persisted = await this.userRepo.save(existingUser);
    // Send email notification if the account was re-enabled or disabled
    try {
      await this.externalAuthRepository.sendAccountStatusEmail(existingUser.attributes.authId, status);
    } catch (err) {
      console.error(`Failed to send account ${status ? 're-enabled' : 'disabled'} email`, err);
    }

    return persisted;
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

    if (query.filters?.notInGroup != null) {
      validateUUIDs([query.filters?.notInGroup], 'group');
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

  async deleteUser(id: UUID, actorId: UUID): Promise<User> {
    const existingUser = await this.userRepo.getById(id);
    if (!existingUser) {
      throw new NotFoundError(`User with ID ${id.attributes.value} not found`);
    }

    await this.externalAuthRepository.deleteAuthExternalUser(existingUser.attributes.authId);

    existingUser.delete(actorId);

    return await this.userRepo.save(existingUser);
  }

  async extendAccountExpiry(userIds: UUID[], newExpiry: Date, principal: Principal, tenantId: UUID): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'user:update', {
      kind: 'user',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/user/extend-account-expiry`,
    });
    const userAccounts = await this.userRepo.getUsersByIds(userIds, tenantId);
    // Validate the user accounts
    if (userAccounts.length !== userIds.length) {
      throw new NotFoundError(`One or more users not found.`);
    }

    if (newExpiry <= new Date()) {
      throw new UnprocessableEntityError('New expiry date must be in the future');
    }

    const updateUserPromises = [];
    // Must restrict if any account's expiry is getting shortened
    for (const user of userAccounts) {
      if (
        user.attributes.accountExpiry !== null &&
        user.attributes.accountExpiry !== undefined &&
        user.attributes.accountExpiry >= newExpiry
      ) {
        throw new UnprocessableEntityError(`Cannot shorten expiry for user ${user.attributes.username}`);
      }
      user.updateAccountExpiry(newExpiry, principal.userId);
      updateUserPromises.push(this.userRepo.save(user));
    }

    await Promise.all(updateUserPromises);
  }

  async unlockAccount(principal: Principal, payload: UnlockAccountRequest): Promise<UnlockAccountResponse> {
    await this.authz.enforceOrThrow(principal, 'user:unlock', {
      kind: 'user:unlock',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}/users/${payload.userId.attributes.value}`,
    });

    const principalUser = await this.userRepo.getById(principal.userId);
    if (!principalUser) {
      throw new NotFoundError(`Principal user with ID ${principal.userId.attributes.value} not found`);
    }

    // Fetch the user entity
    const user = await this.userRepo.getById(payload.userId);
    if (!user) {
      throw new NotFoundError(`User with ID ${payload.userId.attributes.value} not found`);
    }
    if (user.attributes.isLocked === false) {
      return {
        isLocked: false,
        message: 'Account is not locked',
      };
    }

    // Get tenant external auth ID for FusionAuth API calls
    const tenant = await this.tenantRepo.getById(payload.tenantId);
    if (!tenant) {
      throw new NotFoundError(`Tenant with ID ${payload.tenantId.attributes.value} not found`);
    }
    if (tenant.attributes.externalAuthId === null) {
      throw new NotFoundError(`External Auth Tenant ID not found for tenant ${payload.tenantId.attributes.value}`);
    }

    // Step 1: Get all active actions for the user from FusionAuth
    const userActionsResponse = await this.externalAuthRepository.getUserActions({
      authId: user.attributes.authId,
      tenantExternalAuthId: tenant.attributes.externalAuthId,
    });

    // Step 2: Find the action matching the lock action definition (userActionId)
    // Query params already filter for active=true, so we only need to match userActionId
    const lockAction = userActionsResponse.actions.find(action => action.userActionId === this.config.userActionId);

    if (!lockAction) {
      // No active lock actions found - user is not locked or already unlocked
      // Update entity state anyway to ensure consistency
      user.updateLockStatus(false, undefined, principal.userId);
      await this.userRepo.save(user);

      return {
        isLocked: false,
        message: 'Account is not locked',
      };
    }

    // Step 3: Unlock account in FusionAuth by deleting the action instance
    await this.externalAuthRepository.unlockAccount({
      actionInstanceId: lockAction.id,
      actionerAuthId: principalUser.attributes.authId, // The admin performing the unlock
      tenantExternalAuthId: tenant.attributes.externalAuthId,
    });

    // Update entity state to unlock the account
    user.updateLockStatus(false, undefined, principal.userId);

    // Save the entity
    await this.userRepo.save(user);

    return {
      isLocked: false,
      message: 'Account unlocked successfully',
    };
  }

  /**
   * Admin initiates password reset on behalf of a user
   * Requires user:reset-password permission (User Admin or User Manager roles)
   * Validates user is active, then sends password reset email via external auth
   * Logs the attempt for audit purposes
   */
  async adminInitiatePasswordReset(targetUserId: UUID, principal: Principal): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'user:reset-password', {
      kind: 'user',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/users/${targetUserId.attributes.value}`,
    });
    // Fetch target user
    const targetUser = await this.userRepo.getById(targetUserId);
    if (!targetUser) {
      throw new NotFoundError(`User not found`);
    }

    // Validate account is active
    if (!targetUser.attributes.isActive) {
      throw new BadValueError('Cannot process password reset for inactive accounts');
    }

    // Send forgot password link via OAuth2 repo FIRST
    try {
      await this.externalAuthRepository.sendForgotPasswordUrl({
        email: targetUser.attributes.email,
      });

      // Log successful attempt AFTER API call succeeds
      await this.userRepo.savePasswordResetRequest(targetUserId, principal.userId, 'success');
    } catch (error) {
      // Log failed attempt AFTER API call fails
      await this.userRepo.savePasswordResetRequest(targetUserId, principal.userId, 'failed');
      throw error;
    }
  }
}
