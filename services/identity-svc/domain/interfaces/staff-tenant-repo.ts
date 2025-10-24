import type { UUID } from '@intterra/shared-domain/value-objects';
import type { User } from '@domain/entities/user';
import type { Tenant } from '@domain/entities/tenant';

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
  saveStaffTenant(payload: SaveStaffTenantPayload): Promise<void>;
  saveUserWithTenants(payload: {
    user: User;
    tenants: Tenant[];
  }): Promise<{ user: User; tenants: Tenant[] }>;
}
