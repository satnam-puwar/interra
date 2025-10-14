import type { Tenant } from '@domain/entities/tenant';

export interface CreateTenantRequestDTO {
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
}

export interface TenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    name: string;
    contactEmail: string;
    contactNumber: string | null;
    address: string | null;
    isActive: boolean;
    isPublic: boolean;
    status: 'active' | 'inactive';
  };
}

export function transformTenantToDTO(tenant: Tenant): TenantDTO {
  return {
    id: tenant.id.attributes.value,
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString(),
    createdBy: tenant.createdBy.attributes.value,
    updatedBy: tenant.updatedBy.attributes.value,
    attributes: {
      name: tenant.attributes.name,
      contactEmail: tenant.attributes.contactEmail,
      contactNumber: tenant.attributes.contactNumber,
      address: tenant.attributes.address,
      isActive: tenant.attributes.isActive,
      isPublic: tenant.attributes.isPublic,
      status: (tenant.attributes.isActive ? 'active' : 'inactive') as 'active' | 'inactive',
    },
  };
}

export interface TenantWithModulesDTO {
  id: string;
  name: string;
  modules: Array<{
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
  }>;
}
