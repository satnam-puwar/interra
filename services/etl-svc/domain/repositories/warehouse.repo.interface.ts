import type { UUID } from '@intterra/shared-domain/value-objects';
import type { WarehouseEntity, WarehouseEntityType } from '../entities/warehouse-entity.entity';

export interface EntitySearchCriteria {
  entityType?: WarehouseEntityType | undefined;
  integrationId?: UUID | undefined;
  externalSource?: string | undefined;
  synced?: boolean | undefined;
  since?: Date | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

export interface EntityListResult {
  entities: WarehouseEntity[];
  total: number;
  limit: number;
  offset: number;
}

export interface IWarehouseRepository {
  /**
   * Save a single entity to the warehouse (insert or update)
   */
  save(entity: WarehouseEntity): Promise<WarehouseEntity>;

  /**
   * Save multiple entities to the warehouse (bulk insert/update)
   */
  bulkSave(entities: WarehouseEntity[]): Promise<WarehouseEntity[]>;

  /**
   * Find entity by ID
   */
  findById(id: UUID, tenantId: UUID): Promise<WarehouseEntity | null>;

  /**
   * Find entity by external ID and source
   */
  findByExternalId(
    externalId: string,
    externalSource: string,
    entityType: WarehouseEntityType,
    integrationId: UUID,
    tenantId: UUID,
  ): Promise<WarehouseEntity | null>;

  /**
   * List entities with filtering and pagination
   */
  findMany(criteria: EntitySearchCriteria, tenantId: UUID): Promise<EntityListResult>;

  /**
   * Mark entities as synced to target service
   */
  markAsSynced(entityIds: UUID[], tenantId: UUID, principal: UUID): Promise<number>;

  /**
   * Get count of unsynced entities by type
   */
  countUnsynced(tenantId: UUID, entityType?: WarehouseEntityType): Promise<number>;
}
