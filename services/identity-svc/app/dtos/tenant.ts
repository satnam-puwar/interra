import type { Tenant } from '@domain/entities/tenant';
import type { TenantListResponse, TenantResult, UserTenantListResponse } from '@domain/interfaces';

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

export function transformTenantToDTO(tenant: Tenant): TenantResult {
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

/**
 * Response DTO for tenant list endpoints
 */
export interface TenantListItemDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  attributes: {
    name: string;
    contactEmail: string;
    contactNumber: string | null;
    address: string | null;
    isActive: boolean;
    isPublic: boolean;
    modules: Array<{
      id: string;
      name: string;
      description: string | null;
      isActive: boolean;
    }>;
  };
}

export interface TenantListResponseDTO {
  tenants: TenantListItemDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

/**
 * Transforms a TenantListResponse from the service layer to a DTO for API responses.
 * This ensures consistent response structure across multiple tenant list endpoints.
 *
 * @param response - The tenant list response from the service layer
 * @returns Transformed DTO matching the API schema
 */
export function transformTenantListResponseToDTO(
  response: TenantListResponse,
): TenantListResponseDTO {
  return {
    tenants: response.tenants.map(tenant => ({
      id: tenant.id,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
      attributes: {
        name: tenant.name,
        contactEmail: tenant.contactEmail,
        contactNumber: tenant.contactNumber ?? null,
        address: tenant.address ?? null,
        isActive: tenant.isActive,
        isPublic: tenant.isPublic,
        modules: tenant.modules,
      },
    })),
    pagination: response.pagination,
  };
}

export interface UserTenantListItemDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  attributes: {
    name: string;
    contactEmail: string;
    contactNumber: string | null;
    address: string | null;
    isActive: boolean;
    isPublic: boolean;
  };
}

export interface UserTenantListResponseDTO {
  tenants: UserTenantListItemDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

/**
 * Transforms a UserTenantListResponse to a UserTenantListResponseDTO (without modules).
 * Used specifically for the /user-tenants endpoint where module information is not needed.
 *
 * @param response - The user tenant list response from the service layer
 * @returns Transformed DTO without modules field
 */
export function transformUserTenantListResponseToDTO(
  response: UserTenantListResponse,
): UserTenantListResponseDTO {
  return {
    tenants: response.tenants.map(tenant => ({
      id: tenant.id,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
      attributes: {
        name: tenant.name,
        contactEmail: tenant.contactEmail,
        contactNumber: tenant.contactNumber ?? null,
        address: tenant.address ?? null,
        isActive: tenant.isActive,
        isPublic: tenant.isPublic,
      },
    })),
    pagination: response.pagination,
  };
}
