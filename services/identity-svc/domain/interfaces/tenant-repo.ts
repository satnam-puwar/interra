import type { Tenant } from '@domain/entities/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ITenantRepository {
  save(tenant: Tenant): Promise<Tenant>; // Save entity (handles both insert and update)
  getById(id: UUID): Promise<Tenant | null>;
  getByName(tenantName: string): Promise<Tenant | null>;
  enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: UUID;
    enabledBy: UUID;
  }): Promise<void>;
  getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  >;
  setTenantModuleStatus(tenantId: UUID, moduleId: UUID, status: boolean): Promise<void>;
  searchTenantsWithModules(searchText: string): Promise<
    Array<{
      id: UUID;
      name: string;
      modules: Array<{
        id: UUID;
        name: string;
        description: string | null;
        isActive: boolean;
      }>
    }>
  >;
  delete(id: UUID): Promise<void>;
}
