// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  CreateStaffPayload,
  CreateTenantStaffPayload,
  IStaffService,
} from '@domain/interfaces/staff-service';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError, BadValueError } from '@intterra/errors';
import type { Role, Group } from '@domain/entities';
import { StaffTenant } from '@domain/entities/staff-tenant';
import type { IStaffTenantRepository } from '@domain/interfaces/staff-tenant-repo';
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

  async assignTenantsToStaff(
    payload: CreateTenantStaffPayload,
    principal: Principal,
  ): Promise<StaffTenant[]> {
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
    const user = await this.userRepo.getById(new UUID(userId));
    if (!user) throw new NotFoundError('User not found');

    const defaultTenantId = user.attributes.tenantId.attributes.value;
    let desiredTenantIds: string[];
    if (Boolean(assignAll)) {
      desiredTenantIds = [];
    } else {
      desiredTenantIds = [...new Set(tenantIds)].filter(id => id !== defaultTenantId);
      const tenants = await Promise.all(
        desiredTenantIds.map(async id => this.tenantRepo.getById(new UUID(id))),
      );
      const tenantsNotFound = desiredTenantIds.filter((_, i) => !tenants[i]);
      if (tenantsNotFound.length > 0) {
        throw new NotFoundError('Tenants not found');
      }
    }

    const tenantsDetails = await this.staffTenantRepo.getAllTenantsAndUpdateStaffTenantTable(
      new UUID(userId),
      desiredTenantIds.map(id => new UUID(id)),
      defaultTenantId,
      Boolean(assignAll),
    );
    // Build and upsert StaffTenant entities for final keep set
    const staffTenants = tenantsDetails.map(tenantId =>
      StaffTenant.create(
        {
          userId: new UUID(userId),
          tenantId: new UUID(tenantId),
          isActive: true,
        },
        principal.userId,
        principal.userId,
      ),
    );
    return Promise.all(staffTenants.map(async st => this.staffTenantRepo.save(st)));
  }
}
