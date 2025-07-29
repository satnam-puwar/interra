import type { Tenant, TenantAttributes } from '@domain/entities/tenant';
import type { TenantDTO } from '@app/dtos/tenant';
import type {
  TenantWithModulesDTO
} from '@app/dtos';
import type { TenantDTO } from '@app/dtos/tenant';

export type CreateTenantPayload = Omit<TenantAttributes, 'isActive'>

export interface TenantPayload {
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
  createdBy: string
}

export type UpdateTenantPayload = Partial<TenantAttributes>;

export interface ITenantService {
  createTenant(payload: TenantPayload): Promise<TenantDTO>;
  getTenantById(id: string): Promise<Tenant | null>;
  updateTenantById(id: string, updates: UpdateTenantPayload): Promise<Tenant>;
  activateTenant(id: string): Promise<Tenant>;
  deactivateTenant(id: string): Promise<Tenant>;
  activateTenantModule(tenantId: string, moduleId:string): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;
  deactivateTenantModule(tenantId: string, moduleId:string): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;
  getModulesForTenant(
    tenantId: string
  ): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  >;

  searchTenantsWithModules(query: string): Promise<TenantWithModulesDTO[]>;
}
