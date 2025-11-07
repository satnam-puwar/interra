// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { CreateStaffRequest, CreateTenantStaffPayload, IStaffService } from '@domain/interfaces/staff-service';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError, BadValueError } from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import type { IStaffTenantRepository, StaffTenantData } from '@domain/interfaces/staff-tenant-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
export class StaffService implements IStaffService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly externalAuthRepository: IOauth2Repository,
    private readonly tenantRepo: ITenantRepository,
    private readonly staffTenantRepo: IStaffTenantRepository,
  ) {}

  async createStaff(payload: CreateStaffRequest): Promise<User> {
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds !== undefined && payload.roleIds !== null && payload.roleIds.length > 0) {
      const roleResults = await Promise.all(payload.roleIds.map(async roleId => this.roleRepo.getById(roleId)));

      // Check for missing roles
      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (role === null || role === undefined) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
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
    if (payload.groupIds !== undefined && payload.groupIds !== null && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(groupId));
      const groupResults = await Promise.all(groupPromises);

      // Check for missing groups
      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (group === null || group === undefined) {
          missingGroupIds.push(payload.groupIds![index].attributes.value);
        } else {
          groups.push(group);
        }
      });

      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    const fusionAuthTenantId = await this.tenantRepo.getById(payload.tenantId);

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
        tenantId: fusionAuthTenantId.attributes.externalAuthId,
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
        payload.createdBy,
        payload.updatedBy,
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
        try {
          await this.externalAuthRepository.deleteAuthExternalUser(externalAuthUserId);
        } catch (rollbackError) {
          throw rollbackError;
        }
      }
      throw error;
    }
  }

  async assignTenantsToStaff(payload: CreateTenantStaffPayload, principal: Principal): Promise<StaffTenantData[]> {
    const { userId, tenantIds = [], selectAll: assignAll } = payload;
    await this.authz.enforceOrThrow(principal, 'tenant-staff:update', {
      kind: 'user',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `staff/${principal.userId.attributes.value}/tenant`,
    });

    if (!Boolean(assignAll) && tenantIds.length === 0) {
      throw new BadValueError('Tenant not selected');
    }
    // Ensure user exists
    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');

    const defaultTenantId = user.attributes.tenantId.attributes.value;
    let desiredTenantIds: string[];
    if (Boolean(assignAll)) {
      desiredTenantIds = [];
    } else {
      // Normalize UUID value objects to string ids
      desiredTenantIds = [...new Set(tenantIds.map(t => t.attributes.value))].filter(id => id !== defaultTenantId);
      const tenants = await Promise.all(desiredTenantIds.map(async id => this.tenantRepo.getById(new UUID(id))));
      const tenantsNotFound = desiredTenantIds.filter((_, i) => !tenants[i]);
      if (tenantsNotFound.length > 0) {
        throw new NotFoundError('Tenants not found');
      }
    }

    const tenantsDetails = await this.staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable(
      userId,
      desiredTenantIds.map(id => new UUID(id)),
      defaultTenantId,
      Boolean(assignAll),
    );
    // Upsert plain assignments for final keep set
    return Promise.all(
      tenantsDetails.map(async tenantId =>
        this.staffTenantRepo.save(
          {
            userId: userId,
            tenantId: new UUID(tenantId),
            isActive: true,
          },
          principal.userId,
        ),
      ),
    );
  }
}
