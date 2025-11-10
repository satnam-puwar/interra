import type { User } from '@domain/entities/user';
import type { StaffTenantData } from './staff-tenant-repo';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type StaffStatus = 'active' | 'suspended' | 'disabled';
export type SortStaffDirection = 'asc' | 'desc';
export type StaffSortField = 'username' | 'firstName' | 'lastName' | 'email' | 'phoneNumber' | 'createdAt' | 'isActive';

export interface StaffListFilters {
  status?: StaffStatus[];
  roleIds?: UUID[];
  tenantIds?: UUID[];
  search?: string; // Search by username, name, or email
}

export interface StaffListSort {
  field: StaffSortField;
  direction: SortStaffDirection;
}

export interface StaffListPagination {
  page: number;
  limit: number;
}

export interface StaffListQuery {
  tenantId: string;
  filters?: StaffListFilters;
  sort?: StaffListSort;
  pagination?: StaffListPagination;
}

export interface StaffListItem {
  id: UUID;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  status: StaffStatus;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  roles: {
    id: UUID;
    name: string;
    description: string | null;
    source: 'direct' | 'group'; // Whether role is assigned directly or inherited via group
    groupName?: string; // If source is 'group', which group it comes from
  }[];
  tenants: {
    id: UUID;
    name: string;
    email: string;
  }[];
}

export interface StaffListResponse {
  users: StaffListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

export interface CreateStaffPayload {
  email: string;
  selectAll: boolean;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds?: UUID[];
  tenantIds?: UUID[];
}

export interface CreateTenantStaffPayload {
  userId: UUID;
  tenantIds: UUID[];
  selectAll: boolean;
}

export type UpdateStaffPayload = Partial<Omit<CreateStaffPayload, 'email' | 'selectAll' | 'createdBy' | 'updatedBy'>>;

export interface IStaffService {
  createStaff(payload: CreateStaffPayload, principal: Principal): Promise<User>;
  assignTenantsToStaff(payload: CreateTenantStaffPayload, principal: Principal): Promise<StaffTenantData[]>;
}
