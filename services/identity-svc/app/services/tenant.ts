import { Tenant } from '@domain/entities/tenant';
import { User } from '@domain/entities/user';
import type {
  ITenantService,
  TenantListQuery,
  TenantListResponse,
  TenantPayload,
  TenantResult,
  UpdateTenantPayload,
  UserTenantListResponse,
} from '@domain/interfaces/tenant-service';
import type { TenantModuleStatusPayload } from '@domain/interfaces/tenant-repo';
import type { ITenantRepository, TenantListQueryData } from '@domain/interfaces/tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { transformTenantToDTO } from '@app/dtos';
import type { TenantWithModulesDTO } from '@app/dtos';
import type { IOauth2Repository } from '@domain/interfaces';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IDefaultPasswordRepository } from '@domain/interfaces/default-password-repo';
import type { PasswordAttributes, PasswordPolicyAttributesWithoutTenant } from '@domain/entities/password-policy';
import type { DefaultPasswordPolicy } from '@domain/entities/default-password-policy.entity';
import {
  BadValueError,
  ConfigurationError,
  NotFoundError,
  UniqueConstraintViolationError,
  UnprocessableEntityError,
} from '@intterra/errors';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IModuleService } from '@domain/interfaces/module-service';
import { validatePagination } from '@intterra/http';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export function transformToDTO(input: {
  id: UUID;
  name: string;
  modules: Array<{
    id: UUID;
    name: string;
    description: string | null;
    isActive: boolean;
  }>;
}): TenantWithModulesDTO {
  return {
    id: input.id.attributes.value,
    name: input.name,
    modules: input.modules.map(module => ({
      id: module.id.attributes.value,
      name: module.name ?? '',
      description: module.description,
      isActive: module.isActive ?? false,
    })),
  };
}

export class TenantService implements ITenantService {
  private readonly tenantRepository: ITenantRepository;
  private readonly userRepository: IUserRepository;
  private readonly externalAuthRepository: IOauth2Repository;
  private readonly roleRepository: IRoleRepository;
  private readonly passwordRepository: IPasswordRepository;
  private readonly defaultPasswordRepository: IDefaultPasswordRepository;
  private readonly moduleService: IModuleService;

  constructor(
    private readonly authz: IAuthorizationService,

    tenantRepo: ITenantRepository,
    userRepo: IUserRepository,
    externalAuthRepo: IOauth2Repository,
    roleRepo: IRoleRepository,
    passwordRepo: IPasswordRepository,
    defaultPasswordRepo: IDefaultPasswordRepository,
    moduleService: IModuleService,
  ) {
    this.tenantRepository = tenantRepo;
    this.userRepository = userRepo;
    this.externalAuthRepository = externalAuthRepo;
    this.roleRepository = roleRepo;
    this.passwordRepository = passwordRepo;
    this.defaultPasswordRepository = defaultPasswordRepo;
    this.moduleService = moduleService;
  }

  /**
   * Maps a DefaultPasswordPolicy to PasswordPolicyAttributesWithoutTenant
   * for use when creating external auth tenants.
   */
  private static mapDefaultToPasswordPolicyAttributes(
    globalDefault: DefaultPasswordPolicy,
  ): PasswordPolicyAttributesWithoutTenant {
    return {
      minLength: globalDefault.attributes.minLength,
      maxLength: globalDefault.attributes.maxLength,
      requireUppercase: globalDefault.attributes.requireUppercase,
      requireLowercase: globalDefault.attributes.requireLowercase,
      requireNumber: globalDefault.attributes.requireNumber,
      requireSpecialChar: globalDefault.attributes.requireSpecialChar,
      enforceHistory: globalDefault.attributes.history.enabled,
      historyCount: globalDefault.attributes.history.enabled ? globalDefault.attributes.history.count : null,
      enableMaxAge: globalDefault.attributes.maxAge.enabled,
      maxAgeDays: globalDefault.attributes.maxAge.enabled ? globalDefault.attributes.maxAge.days : null,
      enableMinAge: globalDefault.attributes.minAge.enabled,
      minAgeDays: globalDefault.attributes.minAge.enabled ? globalDefault.attributes.minAge.days : null,
      requireChangeOnFirstLogin: globalDefault.attributes.requireChangeOnFirstLogin,
    };
  }

  /**
   * Maps a DefaultPasswordPolicy to PasswordAttributes with tenantId
   * for use when creating per-tenant password policies.
   */
  private static mapDefaultToPasswordAttributes(
    globalDefault: DefaultPasswordPolicy,
    tenantId: string,
  ): PasswordAttributes {
    return {
      tenantId,
      minLength: globalDefault.attributes.minLength,
      maxLength: globalDefault.attributes.maxLength,
      requireUppercase: globalDefault.attributes.requireUppercase,
      requireLowercase: globalDefault.attributes.requireLowercase,
      requireNumber: globalDefault.attributes.requireNumber,
      requireSpecialChar: globalDefault.attributes.requireSpecialChar,
      enforceHistory: globalDefault.attributes.history.enabled,
      historyCount: globalDefault.attributes.history.enabled ? globalDefault.attributes.history.count : null,
      enableMaxAge: globalDefault.attributes.maxAge.enabled,
      maxAgeDays: globalDefault.attributes.maxAge.enabled ? globalDefault.attributes.maxAge.days : null,
      enableMinAge: globalDefault.attributes.minAge.enabled,
      minAgeDays: globalDefault.attributes.minAge.enabled ? globalDefault.attributes.minAge.days : null,
      requireChangeOnFirstLogin: globalDefault.attributes.requireChangeOnFirstLogin,
    };
  }

  /**
   * Validates a password against a password policy.
   * @throws {BadValueError} If password does not meet policy requirements
   */
  private static validatePasswordAgainstPolicy(
    password: string,
    policy: PasswordPolicyAttributesWithoutTenant | PasswordAttributes,
  ): void {
    const errors: string[] = [];

    // Check length
    if (password.length < policy.minLength) {
      errors.push(`Password must be at least ${policy.minLength} characters long`);
    }
    if (policy.maxLength !== null && password.length > policy.maxLength) {
      errors.push(`Password must be at most ${policy.maxLength} characters long`);
    }

    // Check character requirements
    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    if (policy.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    if (policy.requireNumber && !/[0-9]/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    if (policy.requireSpecialChar && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    if (errors.length > 0) {
      throw new BadValueError(`Password does not meet policy requirements: ${errors.join(', ')}`);
    }
  }

  async createTenant(payload: TenantPayload): Promise<TenantResult> {
    const existingTenant = await this.tenantRepository.getByName(payload.name);
    if (existingTenant !== null && existingTenant !== undefined) {
      throw new UniqueConstraintViolationError('Tenant name already exists');
    }

    const existAgencyAdmin = await this.userRepository.getByEmail(payload.initialAdmin.email);
    if (existAgencyAdmin !== null && existAgencyAdmin !== undefined) {
      throw new UniqueConstraintViolationError('Agency admin with this email already exists');
    }

    const existUsername = await this.userRepository.getByUsername(payload.initialAdmin.username);
    if (existUsername !== null && existUsername !== undefined) {
      throw new UniqueConstraintViolationError('Username already exists');
    }

    if (payload.name === null || payload.name === undefined || payload.name.trim() === '') {
      throw new UnprocessableEntityError('Tenant name is required');
    }

    // Fetch global/default password policy first - validate BEFORE creating external tenant
    let globalDefault: DefaultPasswordPolicy;
    try {
      globalDefault = await this.defaultPasswordRepository.get();
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new ConfigurationError('Global default password policy not configured');
      }
      throw error;
    }

    // Validate modules exist BEFORE creating external tenant
    if (payload.modules?.length > 0) {
      for (const moduleId of payload.modules) {
        const module = await this.moduleService.getModuleById(moduleId);
        if (!module) {
          throw new NotFoundError(`Module with ID ${moduleId} not found`);
        }
      }
    }

    // Validate password against policy BEFORE creating external tenant
    const passwordPolicy = TenantService.mapDefaultToPasswordPolicyAttributes(globalDefault);
    TenantService.validatePasswordAgainstPolicy(payload.initialAdmin.temporaryPassword, passwordPolicy);

    let externalTenantId: UUID | null = null;
    let internalTenantId: UUID | null = null;
    let internalTenantAdminUser: UUID | null = null;
    let passwordPolicyId: UUID | null = null;
    try {
      // Create the tenant in the external auth system (include password policy in the create request)
      const externalAuthTenant = await this.externalAuthRepository.createExternalTenant(payload.name, passwordPolicy);
      externalTenantId = externalAuthTenant.tenantId;

      // CREATE entity in domain layer
      const tenant = Tenant.create(
        {
          name: payload.name,
          contactEmail: payload.contactEmail,
          contactNumber: payload.contactNumber ?? null,
          address: payload.address ?? null,
          isActive: true,
          externalAuthId: externalAuthTenant.tenantId,
        },
        new UUID(payload.createdBy),
        new UUID(payload.createdBy),
      );

      const savedTenant = await this.tenantRepository.save(tenant);
      internalTenantId = savedTenant.id;

      // Ensure per-tenant password policy exists in our DB: fetch existing, otherwise create from global default
      const existingPolicy = await this.passwordRepository.getByTenantId(savedTenant.id);
      if (!existingPolicy) {
        const passwordAttrs = TenantService.mapDefaultToPasswordAttributes(
          globalDefault,
          savedTenant.id.attributes.value,
        );

        const newPolicyId = new UUID();
        passwordPolicyId = newPolicyId;
        await this.passwordRepository.save(passwordAttrs, new UUID(payload.createdBy), newPolicyId);
        // No need to push to external auth here; the external tenant was created with the policy in the create call above
      }

      // Enable modules for tenant (validation already done above)
      if (payload.modules?.length > 0) {
        await Promise.all(
          payload.modules.map(async moduleId =>
            this.tenantRepository.enableModuleForTenant({
              tenantId: savedTenant.id,
              moduleId: new UUID(moduleId),
              enabledBy: new UUID(payload.createdBy),
            }),
          ),
        );
      }

      // Create external auth user
      const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
        email: payload.initialAdmin.email,
        password: payload.initialAdmin.temporaryPassword,
        firstName: payload.initialAdmin.firstName,
        lastName: payload.initialAdmin.lastName,
        tenantId: externalAuthTenant.tenantId,
      });

      // Get the assigned modules and their roles. Then assign those roles to the user
      const assignedModules = await this.tenantRepository.getTenantModules(savedTenant.id);
      if (assignedModules === undefined || assignedModules.length === 0) {
        throw new BadValueError('No modules assigned to tenant');
      }

      // Fetch the roles associated with the assigned modules
      const adminRoles = await this.roleRepository.getRolesByModules(
        assignedModules.map(module => module.id),
        savedTenant.id,
      );

      if (adminRoles === undefined || adminRoles.length === 0) {
        throw new ConfigurationError('No roles found for the assigned modules');
      }
      // TODO: add administrative roles to the user
      const adminUser = User.create(
        {
          authId: externalauthUser.authId,
          tenantId: savedTenant.id,
          firstName: payload.initialAdmin.firstName,
          lastName: payload.initialAdmin.lastName,
          email: payload.initialAdmin.email,
          username: payload.initialAdmin.username,
          ...(payload.initialAdmin.phoneNumber != null && {
            phoneNumber: payload.initialAdmin.phoneNumber,
          }),
          middleName: null,
          isActive: true,
        },
        adminRoles,
        new UUID(payload.createdBy),
        new UUID(payload.updatedBy),
      );

      await this.userRepository.save(adminUser);
      internalTenantAdminUser = adminUser.id;

      return transformTenantToDTO(savedTenant);
    } catch (error) {
      // Rollback logic in case of failure
      if (internalTenantAdminUser === null) {
        // Delete the external tenant record. Is also deletes the users under the tenant in external auth
        if (externalTenantId !== null) {
          await this.externalAuthRepository.deleteExternalTenant(externalTenantId);
        }
        // Delete the tenant from our DB as well
        if (internalTenantId !== null) {
          // Clean up password policy if it was created
          if (passwordPolicyId !== null) {
            try {
              await this.passwordRepository.delete(passwordPolicyId);
            } catch {
              // Ignore errors during cleanup - tenant deletion will cascade if needed
            }
          }
          await this.tenantRepository.delete(internalTenantId);
        }
      }
      // Always throw to avoid falling through without returning
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to create tenant. Please try again later.');
    }
  }

  async getTenantModules(id: string): Promise<
    {
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }[]
  > {
    const uuid = new UUID(id);
    return this.tenantRepository.getTenantModules(uuid);
  }

  async getTenantById(id: string): Promise<Tenant | null> {
    const uuid = new UUID(id);
    return await this.tenantRepository.getById(uuid);
  }

  async updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant> {
    const uuid = new UUID(id);
    const actorUuid = new UUID(updates.updatedBy);

    const existingTenant = await this.tenantRepository.getById(uuid);
    if (existingTenant === null || existingTenant === undefined) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    // Use domain methods for updates
    if (updates.name != null) {
      existingTenant.renameTenant(updates.name, actorUuid);
    }

    if (updates.contactEmail != null || updates.contactNumber !== undefined || updates.address !== undefined) {
      existingTenant.updateContactDetails(
        updates.contactEmail ?? existingTenant.attributes.contactEmail,
        updates.contactNumber !== undefined ? updates.contactNumber : existingTenant.attributes.contactNumber,
        updates.address !== undefined ? updates.address : existingTenant.attributes.address,
        actorUuid,
      );
    }

    if (updates.isActive !== undefined) {
      if (updates.isActive) {
        existingTenant.activate(actorUuid);
      } else {
        existingTenant.deactivate(actorUuid);
      }
    }

    return this.tenantRepository.save(existingTenant);
  }

  async setTenantStatus(id: string, status: boolean, actorId: string): Promise<void> {
    const uuid = new UUID(id);
    const actorUuid = new UUID(actorId);

    const existingTenant = await this.tenantRepository.getById(uuid);
    if (existingTenant === null || existingTenant === undefined) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    if (status) {
      existingTenant.activate(actorUuid);
    } else {
      existingTenant.deactivate(actorUuid);
    }

    await this.tenantRepository.save(existingTenant);
  }

  async setTenantPublicStatus(id: string, isPublic: boolean, actorId: string): Promise<void> {
    const uuid = new UUID(id);
    const actorUuid = new UUID(actorId);

    const existingTenant = await this.tenantRepository.getById(uuid);
    if (existingTenant === null || existingTenant === undefined) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    existingTenant.setPublicStatus(isPublic, actorUuid);
    await this.tenantRepository.save(existingTenant);
  }

  async setTenantModuleStatus(payload: TenantModuleStatusPayload, principal: Principal): Promise<void> {
    // implement enforceOrThrow
    await this.authz.enforceOrThrow(principal, 'tenant-module:update', {
      kind: 'tenant-module',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenant_id.attributes.value}/tenant-module`,
    });
    await this.tenantRepository.setTenantModuleStatus(payload);
  }

  async searchTenantsWithModules(query: TenantListQuery): Promise<TenantListResponse> {
    validatePagination(query.pagination);

    // Map service types to repository types
    const repoQuery: TenantListQueryData = {
      ...(query.filters && {
        filters: {
          ...(query.filters.isActive !== undefined && { isActive: query.filters.isActive }),
          ...(query.filters.search != null && query.filters.search.trim() !== '' && { search: query.filters.search }),
        },
      }),
      ...(query.sort && {
        sort: {
          field: query.sort.field,
          direction: query.sort.direction,
        },
      }),
      ...(query.pagination && {
        pagination: query.pagination,
      }),
    };

    const data = await this.tenantRepository.searchTenantsWithModules(repoQuery);

    return {
      tenants: data.tenants,
      pagination: data.pagination,
    };
  }

  async getTenantsByUserId(
    userId: UUID,
    query: TenantListQuery,
    principal: Principal,
  ): Promise<UserTenantListResponse> {
    await this.authz.enforceOrThrow(principal, 'tenants:read', {
      kind: 'tenants-by-userId',
      tenant: principal.tenantId,
      id: userId.attributes.value,
      service: SERVICE_NAME,
      uri: `user/${userId.attributes.value}/tenants`,
    });
    validatePagination(query.pagination);
    const repoQuery: TenantListQueryData = {
      ...(query.filters && {
        filters: {
          ...(query.filters.isActive !== undefined && { isActive: query.filters.isActive }),
          ...(query.filters.search != null && query.filters.search.trim() !== '' && { search: query.filters.search }),
        },
      }),
      ...(query.sort && {
        sort: {
          field: query.sort.field,
          direction: query.sort.direction,
        },
      }),
      ...(query.pagination && {
        pagination: query.pagination,
      }),
    };

    const data = await this.tenantRepository.getTenantsByUserId(userId, repoQuery);

    return {
      tenants: data.tenants,
      pagination: data.pagination,
    };
  }
}
