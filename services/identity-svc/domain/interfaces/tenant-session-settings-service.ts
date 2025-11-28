// domain/interfaces/tenant-session-settings-service.ts
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { TenantSessionSettings } from '@domain/entities/tenant-session-settings';

export interface SetTenantSessionSettingsRequest {
  tenantId: UUID;
  maxConcurrentSessions: number;
  maxInactivePeriodSeconds: number;
}

export interface ITenantSessionSettingsService {
  setTenantSessionSettings(principal: Principal, body: SetTenantSessionSettingsRequest): Promise<TenantSessionSettings>;
  getTenantSessionSettings(principal: Principal, tenantId: UUID): Promise<TenantSessionSettings>;
}
