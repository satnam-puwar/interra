import type { IAuthorizationService } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { ITenantSessionSettingsRepository } from '@domain/interfaces/tenant-session-settings-repo';
import type {
  SetTenantSessionSettingsRequest,
  ITenantSessionSettingsService,
} from '@domain/interfaces/tenant-session-settings-service';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { TenantSessionSettings } from '@domain/entities/tenant-session-settings';
import { NotFoundError } from '@intterra/errors';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';

export class TenantSessionSettingsService implements ITenantSessionSettingsService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly tenantSessionSettingsRepo: ITenantSessionSettingsRepository,
    private readonly tenantRepository: ITenantRepository,
  ) {}

  async getTenantSessionSettings(principal: Principal, tenantId: UUID): Promise<TenantSessionSettings> {
    await this.authz.enforceOrThrow(principal, 'tenant-session-settings:get', {
      kind: 'tenant-session-settings',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}`,
    });
    const result = await this.tenantSessionSettingsRepo.getTenantSessionSettings(tenantId);
    if (result === null) {
      throw new NotFoundError('No existing tenant session settings found for tenant');
    }
    return result;
  }

  async setTenantSessionSettings(
    principal: Principal,
    payload: SetTenantSessionSettingsRequest,
  ): Promise<TenantSessionSettings> {
    await this.authz.enforceOrThrow(principal, 'tenant-session-settings:create', {
      kind: 'tenant-session-settings',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}`,
    });

    // Get tenant to verify it exists
    const tenant = await this.tenantRepository.getById(payload.tenantId);
    if (!tenant) {
      throw new NotFoundError('Tenant not found');
    }

    // Get existing settings or create new ones
    let settings = await this.tenantSessionSettingsRepo.getTenantSessionSettings(payload.tenantId);

    if (settings === null) {
      // Create new settings
      settings = TenantSessionSettings.create(
        {
          tenantId: payload.tenantId,
          maxConcurrentSessions: payload.maxConcurrentSessions,
          maxInactivePeriodSeconds: payload.maxInactivePeriodSeconds,
        },
        {
          createdBy: principal.userId,
          updatedBy: principal.userId,
        },
      );
    } else {
      // Update existing settings
      settings.updateSettings(
        {
          maxConcurrentSessions: payload.maxConcurrentSessions,
          maxInactivePeriodSeconds: payload.maxInactivePeriodSeconds,
        },
        principal.userId,
      );
    }

    // Save settings to database
    return await this.tenantSessionSettingsRepo.save(settings);
  }
}
