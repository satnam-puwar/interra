import type { User } from '@domain/entities';
import type { Tenant } from '@domain/entities';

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
