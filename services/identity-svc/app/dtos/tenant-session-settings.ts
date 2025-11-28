import type { TenantSessionSettings } from '@domain/entities/tenant-session-settings';

export interface TenantSessionSettingsDTO {
  maxConcurrentSessions: number;
  maxInactivePeriodSeconds: number;
}

export function transformTenantSessionSettingsToDTO(settings: TenantSessionSettings): TenantSessionSettingsDTO {
  return {
    maxConcurrentSessions: settings.maxConcurrentSessions,
    maxInactivePeriodSeconds: settings.maxInactivePeriodSeconds,
  };
}
