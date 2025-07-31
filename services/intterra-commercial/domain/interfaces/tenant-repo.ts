import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';

// export type UpdateTenantPayload = Partial<Omit<TenantAttributes, 'isActive'>>;


export interface ITenantRepository {
  add(attrs: TenantAttributes): Promise<Tenant>;
  getById(id: UUID): Promise<Tenant | null>;
  getByName(tenantName: string): Promise<Tenant | null>;
  update(id: UUID, updates: Partial<TenantAttributes>): Promise<Tenant>;
  enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: UUID;
    enabledBy: string | null;
  }): Promise<void>;

  getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;

  activeModuleById(tenantId: UUID, moduleId: UUID, status: boolean): Promise<void>;

  deactivateModuleById(tenantId: UUID, moduleId: UUID, status: boolean): Promise<void>;

  searchTenantsWithModules(searchText: string): Promise<
    Array<{
      id: UUID;
      name: string;
      modules: Array<{
        id: UUID;
        name: string;
        description: string | null;
        isCoreModule: boolean;
        isActive: boolean;
      }>
    }>
  >;
}
