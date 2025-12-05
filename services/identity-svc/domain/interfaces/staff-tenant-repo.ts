import type { UUID } from '@intterra/shared-domain/value-objects';
import type { User } from '@domain/entities/user';
import type { Tenant } from '@domain/entities/tenant';
import type { Status, SortDir } from './user-repo';

// Re-export for consumers of this module
export type { Status, SortDir };

export type StaffSortColumn =
  | 'username'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phoneNumber'
  | 'createdAt'
  | 'updatedAt'
  | 'isActive';

export interface StaffRole {
  id: string;
  name: string;
  description: string | null;
}

export interface StaffTenant {
  id: string;
  name: string;
  email: string;
}

export interface StaffListFilter {
  status?: Status[];
  roleIds?: string[];
  search?: string; // Search by username, name, or email
}

export interface StaffListSorts {
  field: StaffSortColumn;
  direction: SortDir;
}

export interface StaffListPaginations {
  page: number;
  limit: number;
}

export interface StaffListQueryData {
  filters?: StaffListFilter;
  sort?: StaffListSorts;
  pagination?: StaffListPaginations;
}

export interface StaffListItems {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  status: Status;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  roles: StaffRole[];
  tenants: StaffTenant[];
}

export interface StaffListData {
  users: StaffListItems[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

/**
 * Basic staff tenant row from identity.staff_tenants table
 */
export type StaffTenantRow = {
  id: string;
  userId: string;
  tenantId: string;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  createdBy: string;
  updatedBy: string;
};

export interface CreateStaffTenantData {
  userId: UUID;
  tenantId: UUID;
  isActive: boolean;
}

export interface StaffTenantData {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  attributes: {
    userId: UUID;
    tenantId: UUID;
    isActive: boolean;
  };
}

export interface SaveStaffTenantPayload {
  userId: UUID;
  tenantIds: UUID[];
  createdBy: UUID;
  updatedBy: UUID;
}

export interface IStaffTenantRepository {
  save(input: CreateStaffTenantData, userId: UUID): Promise<StaffTenantData>;
  getAllTenantsAndUpdateStaffTenantTable(
    userId: UUID,
    tenantIdsToKeep: UUID[],
    defaultTenantId: string,
    assignAll: boolean,
  ): Promise<string[]>;
  saveUserWithTenants(payload: { user: User; tenants: Tenant[] }): Promise<{ user: User; tenants: Tenant[] }>;
  getUserTenants(userId: string): Promise<StaffTenant[]>;
  getStaff(query: StaffListQueryData): Promise<StaffListData>;
}
