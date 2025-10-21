import type { UUID } from '@intterra/shared-domain/value-objects';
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
export type StaffStatus = 'active' | 'suspended' | 'disabled';
export interface StaffListFilters {
  status?: StaffStatus[];
  roleIds?: UUID[];
  tenantIds?: UUID[];
  search?: string; // Search by username, name, or email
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

export interface SaveStaffTenantPayload {
  userId: UUID;
  tenantId: UUID;
  isActive: boolean;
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
  saveStaffTenant(payload: SaveStaffTenantPayload): Promise<void>;
}
