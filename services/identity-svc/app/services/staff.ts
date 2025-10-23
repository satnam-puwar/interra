import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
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
import type { Role, Tenant } from '@domain/entities';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import type { IStaffTenantRepository, StaffTenantData } from '@domain/interfaces/staff-tenant-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';

export class StaffService implements IStaffService {
  private readonly config: ExternalauthConfig;

  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly staffTenantRepo: IStaffTenantRepository,
    private readonly tenantRepo: ITenantRepository,
    private readonly entraUserService: IEntraService,
    private readonly db: Kysely<IdentityDatabase>,
  ) {
    this.config = getExternalauthConfig();
  }

  async createStaff(payload: CreateStaffPayload, principal: Principal): Promise<User> {
    await this.authz.enforceOrThrow(principal, 'create-staff:create', {
      kind: 'create-staff',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${principal.tenantId.attributes.value}/staff`,
    });
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email already exists`);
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
        `User with email not found in Microsoft Entra ID or missing external ID`,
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
      // Only keep valid and active roles, ignore missing or inactive ones
      roles.push(
        ...roleResults.filter(
          (role): role is Role => role !== null && role.attributes.isActive === true,
        ),
      );
    }

    // Re-validate and narrow values without non-null assertions
    const { firstname, lastname, middlename, username } = entraLookup;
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

    const normalizedUsername =
      typeof username === 'string' && username.trim() !== ''
        ? username.trim()
        : payload.email.split('@')[0];

    // Execute user creation and staff-tenant assignments in a single transaction
    const { savedUser, assignedTenants } = await this.db.transaction().execute(async trx => {
      // 1. Create and save user
      const user = User.create(
        {
          authId: new UUID(authId),
          tenantId: principal.tenantId,
          firstName: firstname,
          middleName: normalizedMiddleName,
          lastName: lastname,
          email: payload.email,
          username: normalizedUsername,
          isActive: true,
        },
        roles,
        payload.createdBy,
        payload.updatedBy,
      );
      const savedUser = await this.userRepo.save(user, trx);

      // 2. Build unique tenant IDs and collect tenant objects
      const uniqueTenants: Tenant[] = [];
      const seen = new Set<string>();
      const addTenant = (tenant: Tenant): void => {
        const key = tenant.id.attributes.value;
        if (!seen.has(key)) {
          seen.add(key);
          uniqueTenants.push(tenant);
        }
      };

      if (payload.selectAll === true) {
        const tenantsList = await this.tenantRepo.getAllTenants();
        for (const t of tenantsList) {
          addTenant(t);
        }
      } else {
        if (payload.tenantIds) {
          // Fetch tenant objects for the provided IDs
          const tenants = await Promise.all(
            payload.tenantIds.map(async id => this.tenantRepo.getById(id)),
          );
          for (const t of tenants) {
            if (t !== null) addTenant(t);
          }
        }
      }

      // 3. Save all staff-tenant relationships within transaction
      if (uniqueTenants.length > 0) {
        await Promise.all(
          uniqueTenants.map(async tenant =>
            trx
              .insertInto('identity.staff_tenants')
              .values({
                userId: savedUser.id.attributes.value,
                tenantId: tenant.id.attributes.value,
                isActive: true,
                createdBy: payload.createdBy.attributes.value,
                updatedBy: payload.updatedBy.attributes.value,
                createdAt: new Date(),
                updatedAt: new Date(),
              })
              .onConflict(oc =>
                oc.columns(['userId', 'tenantId']).doUpdateSet({
                  isActive: true,
                  updatedBy: payload.updatedBy.attributes.value,
                  updatedAt: new Date(),
                }),
              )
              .execute(),
          ),
        );
      }

      return { savedUser, assignedTenants: uniqueTenants };
    });

    // Attach roles and tenants to the user object for the response
    const userWithRolesAndTenants = Object.assign(savedUser, {
      tenants: assignedTenants,
    });

    // Set roles on the user (they were already saved but may not be in savedUser)
    userWithRolesAndTenants.setRoles(roles);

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

    return userWithRolesAndTenants;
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
    const user = await this.userRepo.getById(userId);
    if (!user) throw new NotFoundError('User not found');

    const defaultTenantId = user.attributes.tenantId.attributes.value;
    let desiredTenantIds: UUID[];
    if (Boolean(assignAll)) {
      desiredTenantIds = [];
    } else {
      desiredTenantIds = [...new Set(tenantIds)].filter(
        id => id.attributes.value !== defaultTenantId,
      );
      const tenants = await Promise.all(
        desiredTenantIds.map(async id => this.tenantRepo.getById(id)),
      );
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
