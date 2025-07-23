export interface CreateTenantPayload {
  name: string;
  adminEmail: string;
  modules: string[];
  description?: string;
  domain?: string;
  address?: string;
  phone?: string;
  contractId?: string;
  configurationSettings?: Record<string, any>;
  initialAdmin?: {
    email: string;
    temporaryPassword: string;
    firstName?: string;
    lastName?: string;
  };

  createdByAdmin: string;
}
