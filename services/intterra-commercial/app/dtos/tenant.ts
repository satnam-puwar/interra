import type { Tenant } from '@domain/entities/tenant';
import type { UUID } from '@intterra/shared-domain/value-objects';


export interface CreateTenantPayload {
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
  };
}

export interface TenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  createdBy: string;
}

export function transformTenantToDTO(tenant: Tenant): TenantDTO {
  return {
    id: tenant.id.attributes.value,
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString(),
    name: tenant.attributes.name,
    contactEmail: tenant.attributes.contactEmail as string,
    contactNumber: tenant.attributes.contactNumber as string | null,
    address: tenant.attributes.address as string | null,
    isActive: tenant.attributes.isActive ?? true,
    createdBy: tenant.attributes.createdBy as string,
  };
}
export interface TenantWithModulesDTO {
  id: UUID;
  name: string;
  modules: Array<{
    id: UUID;
    name: string;
    description: string | null;
    isCoreModule: boolean;
    isActive: boolean;
  }>
};

export interface TenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  createdBy: string;
}

