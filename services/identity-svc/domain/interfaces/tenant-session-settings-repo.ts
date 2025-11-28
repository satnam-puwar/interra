import type { TenantSessionSettings } from '@domain/entities/tenant-session-settings';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITenantSessionSettingsRepository {
  save(settings: TenantSessionSettings): Promise<TenantSessionSettings>;
  getTenantSessionSettings(tenantId: UUID): Promise<TenantSessionSettings | null>;
}
