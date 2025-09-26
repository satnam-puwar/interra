export interface TenantTncSettingsTable {
  id: string;
  tenantId: string;
  isEnabled: boolean;
  lastUpdatedBy: string | null;
  updatedAt: Date | null;
}
