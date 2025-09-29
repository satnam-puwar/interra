// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IStaffService } from '@domain/interfaces/staff-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import type { CreateStaffPayload } from '@domain/interfaces/staff-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import type { PgStaffTenantRepo } from '@infrastructure/repositories/pg-staff-tenant-repo';

export class StaffService implements IStaffService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly externalAuthRepository: IOauth2Repository,
    private readonly tenantRepo: ITenantRepository,
    private readonly staffTenantRepo: PgStaffTenantRepo,
  ) {}

  async createStaff(payload: CreateStaffPayload): Promise<User> {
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

    const fusionAuthTenantId = await this.tenantRepo.getById(new UUID(payload.tenantId));

    if (fusionAuthTenantId === null) {
      throw new NotFoundError(`Tenant not found in the system`);
    }

    if (fusionAuthTenantId.attributes.externalAuthId === null) {
      throw new NotFoundError(`External Auth Tenant ID not found`);
    }

    let externalAuthUserId = null;
    let internalUserId = null;
    try {
      const externalAuthUser = await this.externalAuthRepository.createAuthExternalStaff({
        email: payload.email,
        password: payload.password,
        firstName: payload.firstName,
        lastName: payload.lastName,
        tenantId: new UUID(fusionAuthTenantId.attributes.externalAuthId),
      });
      externalAuthUserId = externalAuthUser.authId;

      // CREATE entity in domain layer using the authId from external auth
      const user = User.create(
        {
          authId: externalAuthUser.authId,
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
        new UUID(payload.updatedBy),
      );

      // Assign groups if any
      if (groups.length > 0) {
        user.setGroups(groups);
      }
      const savedUser = await this.userRepo.save(user);
      internalUserId = savedUser.id;

      return savedUser;
    } catch (error) {
      if (internalUserId === null) {
        if (externalAuthUserId !== null) {
          try {
            await this.externalAuthRepository.deleteAuthExternalUser(externalAuthUserId);
          } catch (rollbackError) {
            console.error('Failed to rollback external auth user:', rollbackError);
          }
        }
      }
      throw error;
    }
  }

  async assignTenants(userId: string, tenantIds: string[], actorId: string): Promise<void> {
    // Basic validation
    if (tenantIds.length === 0) return;

    // Ensure user exists
    const user = await this.userRepo.getById(new UUID(userId));
    if (!user) {
      throw new NotFoundError(`User ${userId} not found`);
    }

    // Filter out the primary tenantId (already on user record) if included to avoid duplication
    const filteredTenantIds = tenantIds.filter(
      t => t !== user.attributes.tenantId.attributes.value,
    );
    if (filteredTenantIds.length === 0) return;

    const uniqueIds = Array.from(new Set(filteredTenantIds));

    await this.staffTenantRepo.assignTenants(
      new UUID(userId),
      uniqueIds.map(id => new UUID(id)),
      new UUID(actorId),
    );
  }
}
