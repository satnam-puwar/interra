import { Tenant } from '@domain/entities/tenant';
import { User } from '@domain/entities/user';
import type {
  ITenantService,
  TenantListQuery,
  TenantListResponse,
  TenantPayload,
  UpdateTenantPayload,
} from '@domain/interfaces/tenant-service';
import type { TenantModuleStatusPayload } from '@domain/interfaces/tenant-repo';
import type { ITenantRepository, TenantListQueryData } from '@domain/interfaces/tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantDTO } from '@app/dtos';
import { transformTenantToDTO } from '@app/dtos';
import type { TenantWithModulesDTO } from '@app/dtos';
import type { IOauth2Repository } from '@domain/interfaces';
import {
  BadValueError,
  ConfigurationError,
  NotFoundError,
  UniqueConstraintViolationError,
} from '@intterra/errors';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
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

  constructor(
    private readonly authz: IAuthorizationService,

    tenantRepo: ITenantRepository,
    userRepo: IUserRepository,
    externalAuthRepo: IOauth2Repository,
    roleRepo: IRoleRepository,
  ) {
    this.tenantRepository = tenantRepo;
    this.userRepository = userRepo;
    this.externalAuthRepository = externalAuthRepo;
    this.roleRepository = roleRepo;
  }

  async createTenant(payload: TenantPayload): Promise<TenantDTO> {
    // CREATE entity in domain layer
    const tenant = Tenant.create(
      {
        name: payload.name,
        contactEmail: payload.contactEmail,
        contactNumber: payload.contactNumber ?? null,
        address: payload.address ?? null,
        isActive: true,
      },
      new UUID(payload.createdBy),
      new UUID(payload.createdBy),
    );

    const existTenant = await this.tenantRepository.getByName(tenant.attributes.name);
    if (existTenant) {
      throw new UniqueConstraintViolationError('Tenant name already exists');
    }

    const existAgencyAdmin = await this.userRepository.getByEmail(payload.initialAdmin.email);
    if (existAgencyAdmin) {
      throw new UniqueConstraintViolationError('Agency admin with this email already exists');
    }

    const existUsername = await this.userRepository.getByUsername(payload.initialAdmin.username);
    if (existUsername) {
      throw new UniqueConstraintViolationError('Username already exists');
    }

    const savedTenant = await this.tenantRepository.save(tenant);

    // Continue with module enabling and user creation logic...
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
        authId: new UUID(externalauthUser.authId),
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

    return transformTenantToDTO(savedTenant);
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
    if (!existingTenant) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    // Use domain methods for updates
    if (updates.name != null) {
      existingTenant.renameTenant(updates.name, actorUuid);
    }

    if (
      updates.contactEmail != null ||
      updates.contactNumber !== undefined ||
      updates.address !== undefined
    ) {
      existingTenant.updateContactDetails(
        updates.contactEmail ?? existingTenant.attributes.contactEmail,
        updates.contactNumber !== undefined
          ? updates.contactNumber
          : existingTenant.attributes.contactNumber,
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
    if (!existingTenant) {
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
    if (!existingTenant) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    existingTenant.setPublicStatus(isPublic, actorUuid);
    await this.tenantRepository.save(existingTenant);
  }

  async setTenantModuleStatus(
    payload: TenantModuleStatusPayload,
    principal: Principal,
  ): Promise<void> {
    // implement enforceOrThrow
    await this.authz.enforceOrThrow(principal, 'tenant-module-status:update', {
      kind: 'tenant-module-status',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenant_id.attributes.value}/tenant-module-status`,
    });
    await this.tenantRepository.setTenantModuleStatus(payload);
  }

  async searchTenantsWithModules(query: TenantListQuery): Promise<TenantListResponse> {
    validatePagination(query.pagination);

    // Map service types to repository types
    const repoQuery: TenantListQueryData = {
      ...(query.filters && {
        filters: {
          ...(query.filters.status && { status: query.filters.status }),
          ...(query.filters.search != null &&
            query.filters.search.trim() !== '' && { search: query.filters.search }),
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
}
