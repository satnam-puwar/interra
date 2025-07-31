import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';

// export type UpdateTenantPayload = Partial<Omit<TenantAttributes, 'isActive'>>;


export interface ITenantRepository {
  add(attrs: TenantAttributes): Promise<Tenant>;
  getById(id: string): Promise<Tenant | null>;
  getByTenantName(tenantName: string): Promise<Tenant | null>;
  updateById(id: string, updates: Partial<TenantAttributes>): Promise<Tenant>;
  enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: string;
    enabledBy: string | null;
  }): Promise<void>;

  getTenantModules(
    tenantId: string
  ): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;

  activeModuleById(tenantId: string, moduleId: string, status: boolean): Promise<void>
    ;

  deactivateModuleById(tenantId: string, moduleId: string, status: boolean): Promise<void
  >;

  searchTenantsWithModules(searchText: string): Promise<
    Array<{
      tenantId: string;
      tenantName: string;
      modules: Array<{
        moduleId: string;
        name: string;
        description: string | null;
        isCoreModule: boolean;
        isActive: boolean;
      }>
    }>
  >;


}
