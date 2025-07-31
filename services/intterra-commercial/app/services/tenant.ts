import type { Tenant } from '@domain/entities/tenant';
import type { ITenantService, TenantPayload, UpdateTenantPayload } from '@domain/interfaces/tenant-service';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TenantDTO } from '@app/dtos';
import { transformTenantToDTO } from '@app/dtos';
import type { TenantWithModulesDTO } from '@app/dtos';

export function transformToDTO(input: {
  id: UUID;
  name: string;
  modules: Array<{
    id: UUID;
    name: string;
    description: string | null;
    isCoreModule: boolean;
    isActive: boolean;
  }>
}): TenantWithModulesDTO {
  return {
    id: input.id,
    name: input.name,
    modules: input.modules.map((module) => ({
      id: module.id,
      name: module.name ?? '',
      description: module.description,
      isCoreModule: module.isCoreModule ?? false,
      isActive: module.isActive ?? false,
    })),
  };
}

export class TenantService implements ITenantService {
  private readonly tenantRepository: ITenantRepository;
  private readonly userRepository: IUserRepository;
  private readonly externalAuthRepository: ExternalAuthRepository;

  constructor(tenantRepo: ITenantRepository, userRepo: IUserRepository, externalAuthRepo: ExternalAuthRepository) {
    this.tenantRepository = tenantRepo;
    this.userRepository = userRepo;
    this.externalAuthRepository = externalAuthRepo;
  }

  async createTenant(payload: TenantPayload): Promise<TenantDTO> {
    const savedTenant = await this.tenantRepository.add({
      name: payload.name,
      contactEmail: payload.contactEmail,
      contactNumber: payload.contactNumber ?? null,
      address: payload.address ?? null,
      isActive: true,
      createdBy: payload.createdBy
    });

    if (payload.modules?.length > 0) {
      await Promise.all(
        payload.modules.map(async moduleId =>
          this.tenantRepository.enableModuleForTenant({
            tenantId: savedTenant.id,
            moduleId: new UUID(moduleId),
            enabledBy: payload.createdBy,
          })
        )
      );
    }

    const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
      email: payload.initialAdmin.email,
      password: payload.initialAdmin.temporaryPassword,
      firstName: payload.initialAdmin.firstName,
      lastName: payload.initialAdmin.lastName,
    });

    const createdUser = await this.userRepository.add({
      email: payload.initialAdmin.email,
      username: payload.initialAdmin.username,
      firstName: payload.initialAdmin.firstName,
      lastName: payload.initialAdmin.lastName,
      tenantId: savedTenant.id,
      middleName: null,
      mfaEnabled: false,
      mfaName: null,
      isActive: true,
      isSystemApplicationUser: false,
      authId: new UUID(externalauthUser.authId),
      createdBy: payload.createdBy
    });

    await this.userRepository.userTenantAssign(createdUser.id, savedTenant.id, payload.createdBy);


    const TENANT_ADMIN_ROLE_ID = new UUID('fbc77e1d-27a3-44fb-bf88-68954f4dc2a0'); // currently this is hardcode but replace when role module will integrate
    await this.userRepository.assignRole(
      createdUser.id,
      savedTenant.id,
      TENANT_ADMIN_ROLE_ID,
      payload.createdBy
    );

    return transformTenantToDTO(savedTenant);
  }

  async getTenantModules(id: string): Promise<{
    id: UUID;
    name: string;
    description: string | null;
    isCoreModule: boolean;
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
    return this.tenantRepository.update(uuid, updates);
  }

  async activateTenant(id: string): Promise<Tenant> {
    const uuid = new UUID(id);
    return this.tenantRepository.update(uuid, { isActive: true });
  }

  async deactivateTenant(id: string): Promise<Tenant> {
    const uuid = new UUID(id);
    return this.tenantRepository.update(uuid, { isActive: false });
  }

  async activateTenantModule(tenantId: string, moduleId: string): Promise<Array<{
    id: UUID;
    name: string;
    description: string | null;
    isCoreModule: boolean;
    isActive: boolean;
  }>> {
    const status = true;
    const tenantUuid = new UUID(tenantId);
    const moduleUuid = new UUID(moduleId);
    await this.tenantRepository.activeModuleById(tenantUuid, moduleUuid, status);
    return await this.tenantRepository.getTenantModules(tenantUuid);
  }

  async deactivateTenantModule(tenantId: string, moduleId: string): Promise<Array<{
    id: UUID;
    name: string;
    description: string | null;
    isCoreModule: boolean;
    isActive: boolean;
  }>> {
    const status = false;
    const tenantUuid = new UUID(tenantId);
    const moduleUuid = new UUID(moduleId);
    await this.tenantRepository.deactivateModuleById(tenantUuid, moduleUuid, status);
    return await this.tenantRepository.getTenantModules(tenantUuid);
  }

  async searchTenantsWithModules(query: string): Promise<TenantWithModulesDTO[]> {
    const data = await this.tenantRepository.searchTenantsWithModules(query);
    return data.map(transformToDTO);
  }
}
