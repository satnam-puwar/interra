import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { TenantDTO } from '@app/dtos/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
// Use the canonical payload type from the repository interfaces to avoid duplication
import type { TenantModuleStatusPayload } from './tenant-repo';

export type CreateTenantPayload = Omit<TenantAttributes, 'isActive'>;
export type TenantStatus = 'active' | 'inactive';
export type TenantSortDirection = 'asc' | 'desc';

export type TenantSortField = 'createdAt' | 'updatedAt' | 'isActive';

export interface TenantPayload {
  name: string;
  contactEmail: string;
  contactNumber?: string;
  modules: string[];
  address?: string;
  initialAdmin: {
    email: string;
    temporaryPassword: string;
    username: string;
    firstName: string;
    lastName: string;
    phoneNumber?: string;
  };
  createdBy: string;
  updatedBy: string;
}

export interface TenantListFilters {
  status?: TenantStatus[];
  search?: string;
}

export interface TenantListSort {
  field: TenantSortField;
  direction: TenantSortDirection;
}

export interface TenantListPagination {
  page: number;
  limit: number;
}

export interface TenantListQuery {
  filters?: TenantListFilters;
  sort?: TenantListSort;
  pagination?: TenantListPagination;
}

export interface TenantListItem {
  id: string;
  name: string;
  description: string | null;
  contactEmail: string;
  contactNumber?: string;
  address?: string;
  status: TenantStatus;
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

export interface TenantListResponse {
  tenants: TenantListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

// TenantModuleStatusPayload is imported from './tenant-repo'

export type UpdateTenantPayload = Partial<TenantAttributes> & { updatedBy: string };

export interface ITenantService {
  createTenant(payload: TenantPayload): Promise<TenantDTO>;
  getTenantById(id: string): Promise<Tenant | null>;
  updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant>;
  setTenantStatus(id: string, status: boolean, actorId: string): Promise<void>;
  setTenantPublicStatus(id: string, isPublic: boolean, actorId: string): Promise<void>;
  setTenantModuleStatus(payload: TenantModuleStatusPayload, principal: Principal): Promise<void>;
  getTenantModules(tenantId: string): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  >;

  searchTenantsWithModules(query: TenantListQuery): Promise<TenantListResponse>;
}
