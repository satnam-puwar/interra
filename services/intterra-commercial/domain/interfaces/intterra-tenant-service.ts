import type {
  IntterraTenant,
  IntterraTenantAttributes,
} from '@domain/entities';

// export interface CreateTenantPayload extends Omit<IntterraTenantAttributes, 'tenantId' | 'active'> {}

export interface CreateTenantPayload {
  name: string;
  adminEmail: string;
  address?: string;
  phone?: string;
  modules: string[];
  description?: string;
  domain?: string;
  configurationSettings?: Record<string, any>;
  initialAdmin?: {
    email: string;
    temporaryPassword: string;
    firstName?: string;
    lastName?: string;
  };

  createdByAdmin: string;
}

export type UpdateTenantPayload = Partial<Omit<IntterraTenantAttributes, 'tenantId'>>

export interface ITenantService {
  createTenant(payload: CreateTenantPayload): Promise<IntterraTenant>;

  getTenantById(tenantId: string): Promise<IntterraTenant | null>;

  updateTenantById(tenantId: string, updates: UpdateTenantPayload): Promise<IntterraTenant>;

  activateTenant(tenantId: string): Promise<IntterraTenant>;

  deactivateTenant(tenantId: string): Promise<IntterraTenant>;
}
