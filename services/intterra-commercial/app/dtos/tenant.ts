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
