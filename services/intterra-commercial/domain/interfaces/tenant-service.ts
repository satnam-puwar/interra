import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { TenantDTO } from '@app/dtos/tenant';
import type {
  TenantWithModulesDTO
} from '@app/dtos';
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
  };
  createdBy: string
}

export type UpdateTenantPayload = Partial<TenantAttributes>;

export interface ITenantService {
  createTenant(payload: TenantPayload): Promise<TenantDTO>;
  getTenantById(id: string): Promise<Tenant | null>;
  updateTenant(id: string, updates: UpdateTenantPayload): Promise<Tenant>;
  activateTenant(id: string): Promise<Tenant>;
  deactivateTenant(id: string): Promise<Tenant>;
  activateTenantModule(tenantId: string, moduleId: string): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;
  deactivateTenantModule(tenantId: string, moduleId: string): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;
  getTenantModules(
    tenantId: string
  ): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;

  searchTenantsWithModules(query: string): Promise<TenantWithModulesDTO[]>;
}
