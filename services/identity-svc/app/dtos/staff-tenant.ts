import type { StaffTenantData } from '@domain/interfaces/staff-tenant-repo';

export interface StaffTenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    userId: string;
    tenantId: string;
    isActive: boolean;
  };
}

export function transformTenantStaffToDTO(payload: StaffTenantData): StaffTenantDTO {
  return {
    id: payload.id.attributes.value,
    createdAt: payload.createdAt.toISOString(),
    updatedAt: payload.updatedAt.toISOString(),
    createdBy: payload.createdBy.attributes.value,
    updatedBy: payload.updatedBy.attributes.value,
    attributes: {
      userId: payload.attributes.userId.attributes.value,
      tenantId: payload.attributes.tenantId.attributes.value,
      isActive: payload.attributes.isActive,
    },
  };
}
