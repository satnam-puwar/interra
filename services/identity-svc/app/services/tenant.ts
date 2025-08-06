import { Tenant } from '@domain/entities/tenant';
import { User } from '@domain/entities/user';
import type { ITenantService, TenantPayload, UpdateTenantPayload } from '@domain/interfaces/tenant-service';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantDTO } from '@app/dtos';
import { transformTenantToDTO } from '@app/dtos';
import type { TenantWithModulesDTO } from '@app/dtos';
import type { IOauth2Repository } from '@domain/interfaces';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';

export function transformToDTO(input: {
  id: UUID;
  name: string;
  modules: Array<{
    id: UUID;
    name: string;
    description: string | null;
    isActive: boolean;
  }>
}): TenantWithModulesDTO {
  return {
    id: input.id.attributes.value,
    name: input.name,
    modules: input.modules.map((module) => ({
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

  constructor(tenantRepo: ITenantRepository, userRepo: IUserRepository, externalAuthRepo: IOauth2Repository) {
    this.tenantRepository = tenantRepo;
    this.userRepository = userRepo;
    this.externalAuthRepository = externalAuthRepo;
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
      new UUID(payload.updatedBy)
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
          })
        )
      );
    }

    // Create external auth user
    const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
      email: payload.initialAdmin.email,
      password: payload.initialAdmin.temporaryPassword,
      firstName: payload.initialAdmin.firstName,
      lastName: payload.initialAdmin.lastName,
    });

    const adminUser = User.create(
      {
        authId: new UUID(externalauthUser.authId),
        tenantId: savedTenant.id,
        firstName: payload.initialAdmin.firstName,
        lastName: payload.initialAdmin.lastName,
        email: payload.initialAdmin.email,
        username: payload.initialAdmin.username,
        middleName: null,
        isActive: true,
      },
      new UUID(payload.createdBy),
      new UUID(payload.updatedBy)
    );

    await this.userRepository.save(adminUser);

    // TODO: replace with role assignment
    // await this.userRepository.addAgencyAdmin(
    //   new UUID(adminUser.id.attributes.value),
    //   new UUID(savedTenant.id.attributes.value),
    //   new UUID(payload.createdBy)
    // );

    return transformTenantToDTO(savedTenant);
  }

  async getTenantModules(id: string): Promise<{
    id: UUID;
    name: string;
    description: string | null;
    isActive: boolean;
  }[]> {
    const uuid = new UUID(id);
    return this.tenantRepository.getTenantModules(uuid);
  }

  async getTenantById(id: string): Promise<Tenant | null> {
    const uuid = new UUID(id);
    return await this.tenantRepository.getById(uuid);
  }

  async updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant> {
    const uuid = new UUID(id);

    const existingTenant = await this.tenantRepository.getById(uuid);
    if (!existingTenant) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    // Use domain methods for updates
    if (updates.name != null) {
      existingTenant.renameTenant(updates.name);
    }

    if (updates.contactEmail != null || updates.contactNumber !== undefined || updates.address !== undefined) {
      existingTenant.updateContactDetails(
        updates.contactEmail ?? existingTenant.attributes.contactEmail,
        updates.contactNumber !== undefined ? updates.contactNumber : existingTenant.attributes.contactNumber,
        updates.address !== undefined ? updates.address : existingTenant.attributes.address
      );
    }

    if (updates.isActive !== undefined) {
      if (updates.isActive) {
        existingTenant.activate();
      } else {
        existingTenant.deactivate();
      }
    }

    return this.tenantRepository.save(existingTenant);
  }

  async setTenantStatus(id: string, status: boolean): Promise<void> {
    const uuid = new UUID(id);

    const existingTenant = await this.tenantRepository.getById(uuid);
    if (!existingTenant) {
      throw new NotFoundError(`Tenant with ID ${id} not found`);
    }

    if (status) {
      existingTenant.activate();
    } else {
      existingTenant.deactivate();
    }

    await this.tenantRepository.save(existingTenant);
  }

  async setTenantModuleStatus(tenantId: string, moduleId: string, status: boolean): Promise<void> {
    const tenantUuid = new UUID(tenantId);
    const moduleUuid = new UUID(moduleId);
    await this.tenantRepository.setTenantModuleStatus(tenantUuid, moduleUuid, status);
  }

  async searchTenantsWithModules(query: string): Promise<TenantWithModulesDTO[]> {
    const data = await this.tenantRepository.searchTenantsWithModules(query);
    return data.map(transformToDTO);
  }
}
