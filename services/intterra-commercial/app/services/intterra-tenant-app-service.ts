import type { IntterraTenantRepository } from '@domain/interfaces/intterra-tenant-repo';
import type { IntterraUserRepository } from '@domain/interfaces/intterra-user-repo';
import { IntterraTenant } from '@domain/entities/intterra-tenant';
import type { FusionAuthService } from '@infrastructure/fusionauth/fusionauth-service';
import type {
  CreateTenantPayload,
  UpdateTenantPayload,
  ITenantService,
} from '@domain/interfaces/intterra-tenant-service';
import { CommonError } from '@intterra/errors';

export class IntterraTenantAppService implements ITenantService {
  constructor(private readonly tenantRepository: IntterraTenantRepository,
    private readonly intterraUserRepository:IntterraUserRepository,
    private readonly fusionAuthService:FusionAuthService
  ) {}

  async createTenant(payload: CreateTenantPayload): Promise<IntterraTenant> {
    console.log("payload===", payload);
    const existing = await this.tenantRepository.getByName(payload.name);
    if (existing) {
      throw new CommonError(`Tenant name '${payload.name}' already exists.`, 409);
    }

    const existingAdmin = await this.intterraUserRepository.getByEmail(payload.initialAdmin?.email ?? '');
    if (existingAdmin) {
      throw new CommonError(
        `User with email '${payload.initialAdmin?.email}' already exists.`,
        409
      );
    }

    const savedTenant = await this.tenantRepository.add({
      name: payload.name,
      description: payload.description ?? null,
      domain: payload.domain ?? null,
      adminEmail: payload.adminEmail,
      phone: payload.phone ?? null,
      address: payload.address ?? null,
      createdByAdmin: payload.createdByAdmin,
      configurationSettings: payload.configurationSettings ?? {},
    });
    const newTenant = new IntterraTenant(savedTenant.attributes);
    if (payload.modules?.length > 0) {
      await Promise.all(
        payload.modules.map(async moduleId =>
          this.tenantRepository.enableModuleForTenant({
            tenantId: savedTenant.tenantId,
            moduleId,
            enabledBy: payload.createdByAdmin,
          })
        )
      );
    }

    console.log("savedTenant===", savedTenant);

    const fusionauthUser = await this.fusionAuthService.createIntteraUser({
      email: payload.initialAdmin?.email ?? '',
      password: payload.initialAdmin?.temporaryPassword ?? '',
      firstName: payload.initialAdmin?.firstName ?? '',
      lastName: payload.initialAdmin?.lastName ?? '',
    });

    console.log("fusionauthUser===", fusionauthUser);

    const intterraUser = await this.intterraUserRepository.add({
      email: payload.initialAdmin?.email ?? '',
      firstName: payload.initialAdmin?.firstName ?? '',
      lastName: payload.initialAdmin?.lastName ?? '',
      fusionAuthUserId: fusionauthUser.fusionAuthId,
      primaryTenantId: savedTenant.tenantId,
      userType: 'TENANT_ADMIN',
      title: null,
      agency: null,
      primaryPhone: null,
      secondaryPhone: null,
      skills: null,
      isGuest: false,
      guestExpiry: null,
      communicationPreferences: {
        emailEnabled: true,
        smsEnabled: false,
        inAppEnabled: true,
      },
    });

    console.log("intterraUser===", intterraUser);

    if (intterraUser.userType === 'TENANT_ADMIN') {
      await this.intterraUserRepository.userRoleAssign(
        intterraUser.userId,
        null,
        savedTenant.tenantId,
        '3513ff33-8069-4d19-821a-c42d303c67b8',
        payload.createdByAdmin, // assigned by
      );
    }

    return newTenant;
  }

  async getTenantById(tenantId: string): Promise<IntterraTenant | null> {
    return this.tenantRepository.getById(tenantId);
  }

  async updateTenantById(
    tenantId: string,
    updates: UpdateTenantPayload
  ): Promise<IntterraTenant> {
    return this.tenantRepository.updateByTenantId(tenantId, updates);
  }

  async activateTenant(tenantId: string): Promise<IntterraTenant> {
    const tenant = await this.tenantRepository.getById(tenantId);
    if (!tenant) throw new Error('Tenant not found');

    tenant.activate(); // domain logic
    return this.tenantRepository.updateByTenantId(tenantId, { active: true });
  }

  async deactivateTenant(tenantId: string): Promise<IntterraTenant> {
    const tenant = await this.tenantRepository.getById(tenantId);
    if (!tenant) throw new Error('Tenant not found');

    tenant.deactivate(); // domain logic
    return this.tenantRepository.updateByTenantId(tenantId, { active: false });
  }
}
