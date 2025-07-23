import type { IntterraTenantAttributes, IntterraTenant } from "@domain/entities";
export interface TenantModule {
  tenantId: string,
  moduleId: string,
  enabledBy: string
}

export interface IntterraTenantRepository {

  add(tenant : Omit<IntterraTenantAttributes, 'tenantId' | 'active'>): Promise<IntterraTenant>;
  getById(tenantId: string): Promise<IntterraTenant | null>;
  getByName(name: string): Promise<IntterraTenant | null>;
  updateByTenantId(tenantId: string, tenant: Partial<IntterraTenantAttributes>): Promise<IntterraTenant>;
  enableModuleForTenant(payload : TenantModule): Promise<void>
}