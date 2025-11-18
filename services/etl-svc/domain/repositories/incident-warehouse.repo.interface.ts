import type { UUID } from '@intterra/shared-domain/value-objects';
import type { WarehouseIncident } from '../entities/warehouse-incident.entity';

export interface IncidentSearchCriteria {
  externalSource?: string | undefined;
  synced?: boolean | undefined;
  since?: Date | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

export interface IncidentListResult {
  incidents: WarehouseIncident[];
  total: number;
  limit: number;
  offset: number;
}

export interface IIncidentWarehouseRepository {
  /**
   * Save a single incident to the warehouse (insert or update)
   */
  save(incident: WarehouseIncident): Promise<WarehouseIncident>;

  /**
   * Save multiple incidents to the warehouse (bulk insert/update)
   */
  bulkSave(incidents: WarehouseIncident[]): Promise<WarehouseIncident[]>;

  /**
   * Find incident by ID
   */
  findById(id: UUID, tenantId: UUID): Promise<WarehouseIncident | null>;

  /**
   * Find incident by external ID and source
   */
  findByExternalId(externalId: string, externalSource: string, tenantId: UUID): Promise<WarehouseIncident | null>;

  /**
   * List incidents with filtering and pagination
   */
  findMany(criteria: IncidentSearchCriteria, tenantId: UUID): Promise<IncidentListResult>;

  /**
   * Mark incidents as synced to incident service
   */
  markAsSynced(incidentIds: UUID[], tenantId: UUID, principal: UUID): Promise<number>;

  /**
   * Get count of unsynced incidents
   */
  countUnsynced(tenantId: UUID): Promise<number>;
}
