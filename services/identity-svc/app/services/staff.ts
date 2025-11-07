import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { CreateStaffRequest, CreateTenantStaffPayload, IStaffService } from '@domain/interfaces/staff-service';
import type { IOauth2Repository, ITenantRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Tenant } from '@domain/entities';
import {
  NotFoundError,
  UniqueConstraintViolationError,
  ConfigurationError,
  BadValueError,
} from '@intterra/errors';
import type { Role } from '@domain/entities';
import type { IStaffTenantRepository, StaffTenantData } from '@domain/interfaces/staff-tenant-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class StaffService implements IStaffService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly staffTenantRepo: IStaffTenantRepository,
    private readonly tenantRepo: ITenantRepository,
    private readonly entraUserService: IEntraService,
    private readonly oAuthRepo: IOauth2Repository,
  ) {}

  async createStaff(payload: CreateStaffPayload, principal: Principal): Promise<User> {
    await this.authz.enforceOrThrow(principal, 'staff:create', {
      kind: 'staff',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/staff`,
    });
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email already exists`);
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const roleResults = await Promise.all(payload.roleIds.map(async roleId => this.roleRepo.getById(roleId)));

      // Check for missing roles
      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
        } else {
          roles.push(role);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    const authId = entraLookup.id;
    // Ensure names are present in Entra profile (no fallback to payload names)
    const missingName =
      entraLookup.firstname == null ||
      entraLookup.firstname.trim() === '' ||
      entraLookup.lastname == null ||
      entraLookup.lastname.trim() === '';
    if (missingName) {
      throw new BadValueError('User missing first or last name in Microsoft Entra ID');
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (Array.isArray(payload.roleIds)) {
      // Only keep valid and active roles, ignore missing or inactive ones
      const rolePromises = payload.roleIds.map(async roleId =>
        this.roleRepo.getRoleById(principal.tenantId, roleId),
      );
      const roleResults = await Promise.all(rolePromises);
      // Only keep valid and active roles, ignore missing or inactive ones
      roles.push(
        ...roleResults
          .filter((result): result is { role: Role } => result !== null)
          .map(result => result.role),
      );
    }

    const { firstname, lastname, middlename, username } = entraLookup;

    // Normalize optional middle name: empty string -> null
    const normalizedMiddleName =
      typeof middlename === 'string' && middlename.trim() === '' ? null : (middlename ?? null);

    const normalizedUsername =
      typeof username === 'string' && username.trim() !== ''
        ? username.trim()
        : ((): string => {
            const [localPart = '', domainPart = ''] = payload.email.split('@');
            const base = `${localPart}.${domainPart}`.toLowerCase().replace(/[^a-z0-9._-]/g, '');
            return base.length <= 40 ? base : base.slice(0, 40);
          })();

    let tenantsData: Tenant[] = [];

    if (payload.selectAll === true) {
      tenantsData = await this.tenantRepo.getAllTenants();
    } else if (!payload.selectAll && payload.tenantIds && payload.tenantIds.length > 0) {
      tenantsData = (
        await Promise.all(payload.tenantIds.map(async id => this.tenantRepo.getById(id)))
      ).filter((t): t is Tenant => t !== null);
    } else {
      throw new BadValueError('Tenants not selected');
    }

    // Create user entity
    // firstname and lastname are guaranteed to be non-empty strings due to validation above
    const user = User.create(
      {
        authId: new UUID(authId),
        tenantId: principal.tenantId,
        firstName: firstname!,
        middleName: normalizedMiddleName,
        lastName: lastname!,
        email: payload.email,
        username: normalizedUsername,
        isActive: true,
      },
      roles,
      payload.createdBy,
      payload.updatedBy,
    );

    // Save user and staff-tenant relationships in a single transaction
    const { user: savedUser, tenants: assignedTenants } =
      await this.staffTenantRepo.saveUserWithTenants({
        user,
        tenants: tenantsData,
      });

    // Check if data was saved successfully
    if (savedUser.id == null || !Array.isArray(assignedTenants)) {
      throw new ConfigurationError('Failed to save user or assign tenants');
    }

    // Send magic login email (firstname and lastname are guaranteed non-empty due to validation above)
    await this.oAuthRepo.sendMagicLoginEmail(authId, firstname!, lastname!);

    // Attach tenants to the user object for the response
    const userWithTenants = Object.assign(savedUser, {
      tenants: assignedTenants,
    });

    return userWithTenants;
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
    let desiredTenantIds: UUID[];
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
      desiredTenantIds.map(id => id),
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
