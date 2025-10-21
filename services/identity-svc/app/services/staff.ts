import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type {
  CreateStaffPayload,
  CreateTenantStaffPayload,
  IStaffService,
} from '@domain/interfaces/staff-service';
import type { IEntraService, ITenantRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  NotFoundError,
  UniqueConstraintViolationError,
  ConfigurationError,
  UnauthorizedError,
  BadValueError,
} from '@intterra/errors';
import type { Role } from '@domain/entities';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { IStaffTenantRepository, StaffTenantData } from '@domain/interfaces/staff-tenant-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class StaffService implements IStaffService {
  private readonly config: ExternalauthConfig;

  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly staffTenantRepo: IStaffTenantRepository,
    private readonly tenantRepo: ITenantRepository,
    private readonly entraUserService: IEntraService,
  ) {
    this.config = getExternalauthConfig();
  }

  async createStaff(payload: CreateStaffPayload, principal: Principal): Promise<User> {
    await this.authz.enforceOrThrow(principal, 'create-staff:create', {
      kind: 'create-staff',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}`,
    });
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    // #region Check Email exist in Entra
    const entraLookup = await this.entraUserService.checkUserExists(payload.email);
    if (
      entraLookup.exists === false ||
      entraLookup.id === null ||
      entraLookup.id === undefined ||
      entraLookup.id.trim() === ''
    ) {
      throw new NotFoundError(
        `User with email ${payload.email} not found in Microsoft Entra ID or missing external ID`,
      );
    }

    const authId = entraLookup.id;
    // Ensure names are present in Entra profile (no fallback to payload names)
    const missingName =
      entraLookup.firstname == null ||
      entraLookup.firstname.trim() === '' ||
      entraLookup.lastname == null ||
      entraLookup.lastname.trim() === '';
    if (missingName) {
      throw new NotFoundError('User missing first or last name in Microsoft Entra ID');
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(roleId));
      const roleResults = await Promise.all(rolePromises);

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

    // Re-validate and narrow values without non-null assertions
    const { firstname, lastname, middlename } = entraLookup;
    if (
      firstname == null ||
      firstname.trim() === '' ||
      lastname == null ||
      lastname.trim() === ''
    ) {
      throw new NotFoundError('User missing first or last name in Microsoft Entra ID');
    }

    // Normalize optional middle name: empty string -> null
    const normalizedMiddleName =
      typeof middlename === 'string' && middlename.trim() === '' ? null : (middlename ?? null);

    const user = User.create(
      {
        authId: new UUID(authId),
        tenantId: principal.tenantId,
        firstName: firstname,
        middleName: normalizedMiddleName,
        lastName: lastname,
        email: payload.email,
        username: payload.email,
        isActive: true,
      },
      roles,
      payload.createdBy,
      payload.updatedBy,
    );
    const savedUser = await this.userRepo.save(user);

    const uniqueTenantIds: UUID[] = [];
    const seen = new Set<string>();
    const addTenant = (id: UUID): void => {
      const key = id.attributes.value;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueTenantIds.push(id);
      }
    };
    if (Array.isArray(payload.tenantIds)) {
      for (const id of payload.tenantIds) addTenant(id);
    } else if (payload.tenantIds === 'ALL') {
      // Fetch all tenants and include them
      const tenantsList = await this.tenantRepo.getAllTenants();
      for (const t of tenantsList) addTenant(new UUID(t.id.attributes.value));
    }

    await Promise.all(
      uniqueTenantIds.map(async tenantId =>
        this.staffTenantRepo.save(
          {
            userId: savedUser.id,
            tenantId,
            isActive: true,
          },
          payload.createdBy,
        ),
      ),
    );

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const { apiKey } = this.config;
    if (typeof apiKey !== 'string' || apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }
    // Validate magic login template id before making the request
    if (
      this.config.magicLoginTemplateId == null ||
      (typeof this.config.magicLoginTemplateId === 'string' &&
        this.config.magicLoginTemplateId.trim() === '')
    ) {
      throw new ConfigurationError('Magic login template ID is not configured');
    }
    headers.Authorization = apiKey;
    try {
      await fetch(`${this.config.baseUrl}/api/email/send/${this.config.magicLoginTemplateId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userIds: [authId],
          requestData: {
            firstName: entraLookup.firstname,
            lastName: entraLookup.lastname,
          },
        }),
      });
    } catch (error) {
      // Handle errors
      console.error('Error sending email:', error);
    }

    return savedUser;
  }

  async assignTenantsToStaff(
    payload: CreateTenantStaffPayload,
    principal: Principal,
  ): Promise<StaffTenantData[]> {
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
    // Upsert plain assignments for final keep set
    return Promise.all(
      tenantsDetails.map(async tenantId =>
        this.staffTenantRepo.save(
          {
            userId: new UUID(userId),
            tenantId: new UUID(tenantId),
            isActive: true,
          },
          principal.userId,
        ),
      ),
    );
  }
}
