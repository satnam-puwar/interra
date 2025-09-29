import type { IncidentType } from '@domain/entities';

export interface IIncidentTypeRepository {
  getByTenantId(tenantId: string): Promise<IncidentType[]>;
}
