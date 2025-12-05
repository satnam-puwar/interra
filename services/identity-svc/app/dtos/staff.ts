import type { User } from '@domain/entities';
import type { Tenant } from '@domain/entities';
import type { StaffListResponse, StaffListItem } from '@domain/interfaces/staff-service';

export interface StaffDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    authId: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    email: string;
    username: string;
    phoneNumber?: string;
    isActive: boolean;
    tenantId: string;
  };
  roles: Array<{ id: string; name: string; description?: string }>;
  tenants: Array<{ id: string; name: string; email?: string }>;
}

export function transformStaffToDTO(user: User): StaffDTO {
  const attributes: StaffDTO['attributes'] = {
    authId: user.attributes.authId.attributes.value,
    firstName: user.attributes.firstName,
    lastName: user.attributes.lastName,
    email: user.attributes.email,
    username: user.attributes.username,
    isActive: user.attributes.isActive ?? false,
    tenantId: user.attributes.tenantId.attributes.value,
  };

  if (user.attributes.middleName !== null && user.attributes.middleName !== undefined) {
    attributes.middleName = user.attributes.middleName;
  }

  if (user.attributes.phoneNumber !== undefined) {
    attributes.phoneNumber = user.attributes.phoneNumber;
  }

  // Extract tenants if they exist on the user object (dynamically added)
  const userWithTenants = user as User & { tenants?: Tenant[] };
  const tenants = userWithTenants.tenants ?? [];

  return {
    id: user.id.attributes.value,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    createdBy: user.createdBy.attributes.value,
    updatedBy: user.updatedBy.attributes.value,
    attributes,
    roles: user.roles.map(role => {
      const roleDTO: { id: string; name: string; description?: string } = {
        id: role.id.attributes.value,
        name: role.attributes.name,
      };
      if (role.attributes.description !== null && role.attributes.description !== undefined) {
        roleDTO.description = role.attributes.description;
      }
      return roleDTO;
    }),
    tenants: tenants.map(tenant => {
      const tenantDTO: { id: string; name: string; email?: string } = {
        id: tenant.id.attributes.value,
        name: tenant.attributes.name,
      };
      if (tenant.attributes.contactEmail !== null && tenant.attributes.contactEmail !== undefined) {
        tenantDTO.email = tenant.attributes.contactEmail;
      }
      return tenantDTO;
    }),
  };
}

export interface StaffListDTO {
  id: string;
  attributes: {
    firstName: string;
    lastName: string;
    email: string;
    username: string;
    phoneNumber?: string;
    isActive: boolean;
    status: 'active' | 'suspended' | 'disabled';
    roles: {
      id: string;
      name: string;
      description: string | null;
    }[];
    tenants: {
      id: string;
      name: string;
      email: string;
    }[];
  };
}

export function transformStaffListItemToDTO(staffListItem: StaffListItem): StaffListDTO {
  const attributes: StaffListDTO['attributes'] = {
    firstName: staffListItem.firstName,
    lastName: staffListItem.lastName,
    email: staffListItem.email,
    username: staffListItem.username,
    isActive: staffListItem.isActive,
    status: staffListItem.status,
    roles: staffListItem.roles.map(role => ({
      id: role.id.attributes.value,
      name: role.name,
      description: role.description ?? null,
    })),
    tenants: staffListItem.tenants.map(tenant => ({
      id: tenant.id.attributes.value,
      name: tenant.name,
      email: tenant.email,
    })),
  };

  if (staffListItem.phoneNumber != null) {
    attributes.phoneNumber = staffListItem.phoneNumber;
  }

  return {
    id: staffListItem.id.attributes.value,
    attributes,
  };
}

export function transformStaffListToDTO(staffListResponse: StaffListResponse): {
  users: StaffListDTO[];
  pagination: { total: number; page: number; limit: number };
} {
  return {
    users: staffListResponse.users.map(staff => transformStaffListItemToDTO(staff)),
    pagination: {
      total: staffListResponse.pagination.total,
      page: staffListResponse.pagination.page,
      limit: staffListResponse.pagination.limit,
    },
  };
}
