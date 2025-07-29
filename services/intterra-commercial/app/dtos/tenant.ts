import type { Tenant } from '@domain/entities/tenant';


export interface CreateTenantPayload {
  tenantName: string;
  contactEmail: string;
  modules: string[];
  address?: string;
  phoneNumber?: string;
  defaultRegion?: string;
  storageLocation?: string;
  initialAdmin?: {
    email: string;
    temporaryPassword: string;
    userName: string;
    firstName?: string;
    lastName?: string;
  };
}

export interface TenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  tenantName: string;
  contactEmail: string;
  address: string | null;
  phoneNumber: string | null;
  defaultRegion: string | null;
  storageLocation: string | null;
  isActive: boolean;
  createdBy: string;
}



export function transformTenantToDTO(tenant: Tenant): TenantDTO {
  return {
    id: tenant.id.attributes.value,
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString(),
    tenantName: tenant.attributes.tenantName,
    contactEmail: tenant.attributes.contactEmail as string,
    address: tenant.attributes.address as string | null,
    phoneNumber: tenant.attributes.phoneNumber as string | null,
    defaultRegion: tenant.attributes.defaultRegion as string | null,
    storageLocation: tenant.attributes.storageLocation as string | null,
    isActive: tenant.attributes.isActive ?? true,
    createdBy: tenant.attributes.createdBy as string,
  };
}
export interface TenantWithModulesDTO {
  tenantId: string;
  tenantName: string;
  modules: Array<{
    moduleId: string;
    name: string;
    description: string | null;
    isCoreModule: boolean;
    isActive: boolean;
  }> };

export interface TenantDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  tenantName: string;
  contactEmail: string;
  address: string | null;
  phoneNumber: string | null;
  defaultRegion: string | null;
  storageLocation: string | null;
  isActive: boolean;
  createdBy: string;
}



export function transformTenantToDTO(tenant: Tenant): TenantDTO {
  return {
    id: tenant.id.attributes.value,
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString(),
    tenantName: tenant.attributes.tenantName,
    contactEmail: tenant.attributes.contactEmail as string,
    address: tenant.attributes.address as string | null,
    phoneNumber: tenant.attributes.phoneNumber as string | null,
    defaultRegion: tenant.attributes.defaultRegion as string | null,
    storageLocation: tenant.attributes.storageLocation as string | null,
    isActive: tenant.attributes.isActive ?? true,
    createdBy: tenant.attributes.createdBy as string,
  };
}
