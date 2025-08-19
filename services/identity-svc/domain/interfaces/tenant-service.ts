import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { TenantDTO } from '@app/dtos/tenant';
import type { TenantWithModulesDTO } from '@app/dtos';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type CreateTenantPayload = Omit<TenantAttributes, 'isActive'>

export interface TenantPayload {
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
    phoneNumber?: string | null;
  };
  createdBy: string;
  updatedBy: string;
}

export type UpdateTenantPayload = Partial<TenantAttributes> & { updatedBy: string };

export interface ITenantService {
  createTenant(payload: TenantPayload): Promise<TenantDTO>;
  getTenantById(id: string): Promise<Tenant | null>;
  updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant>;
  setTenantStatus(id: string, status: boolean, actorId: string): Promise<void>;
  setTenantModuleStatus(tenantId: string, moduleId: string, status: boolean): Promise<void>;
  getTenantModules(
    tenantId: string
  ): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  >;

  searchTenantsWithModules(query: string): Promise<TenantWithModulesDTO[]>;
}
