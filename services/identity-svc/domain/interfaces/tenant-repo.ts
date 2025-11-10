import type { Tenant } from '@domain/entities/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type TenantSortDirectionData = 'asc' | 'desc';

export type TenantSortFieldData = 'createdAt' | 'updatedAt' | 'isActive';

export interface TenantListFiltersData {
  isActive?: boolean;
  search?: string;
}

export interface TenantListSortData {
  field: TenantSortFieldData;
  direction: TenantSortDirectionData;
}

export interface TenantListPaginationData {
  page: number;
  limit: number;
}

export interface TenantListQueryData {
  filters?: TenantListFiltersData;
  sort?: TenantListSortData;
  pagination?: TenantListPaginationData;
}

export interface TenantListItemData {
  id: string;
  name: string;
  description: string | null;
  contactEmail: string;
  contactNumber?: string;
  address?: string;
  isActive: boolean;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  modules: {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
  }[];
}

export interface TenantListResponseData {
  tenants: TenantListItemData[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

// User tenant list data (without modules)
export interface UserTenantListItemData {
  id: string;
  name: string;
  description: string | null;
  contactEmail: string;
  contactNumber?: string;
  address?: string;
  isActive: boolean;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserTenantListResponseData {
  tenants: UserTenantListItemData[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface TenantModuleStatusPayload {
  tenant_id: UUID;
  module_id: UUID;
  status: boolean;
  actorId: UUID;
}
export interface ITenantRepository {
  save(tenant: Tenant): Promise<Tenant>;
  getById(id: UUID): Promise<Tenant | null>;
  getAllTenants(): Promise<Tenant[]>;
  getByName(tenantName: string): Promise<Tenant | null>;
  enableModuleForTenant(input: { tenantId: UUID; moduleId: UUID; enabledBy: UUID }): Promise<void>;
  getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  >;
  setTenantModuleStatus(payload: TenantModuleStatusPayload): Promise<void>;
  searchTenantsWithModules(query: TenantListQueryData): Promise<TenantListResponseData>;
  getTenantsByUserId(userId: UUID, query: TenantListQueryData): Promise<UserTenantListResponseData>;
  delete(id: UUID): Promise<void>;
}
