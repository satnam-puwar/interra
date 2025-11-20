import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ODSEntity, ODSEntityType } from '../entities/ods-entity.entity';

export interface EntitySearchCriteria {
  entityType?: ODSEntityType | undefined;
  integrationId?: UUID | undefined;
  externalSource?: string | undefined;
  synced?: boolean | undefined;
  since?: Date | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

export interface EntityListResult {
  entities: ODSEntity[];
  total: number;
  limit: number;
  offset: number;
}

export interface IODSRepository {
  /**
   * Save a single entity to the ODS (insert or update)
   */
  save(entity: ODSEntity): Promise<ODSEntity>;

  /**
   * Save multiple entities to the ODS (bulk insert/update)
   */
  bulkSave(entities: ODSEntity[]): Promise<ODSEntity[]>;

  /**
   * Find entity by ID
   */
  findById(id: UUID, tenantId: UUID): Promise<ODSEntity | null>;

  /**
   * Find entity by external ID and source
   */
  findByExternalId(
    externalId: string,
    externalSource: string,
    entityType: ODSEntityType,
    integrationId: UUID,
    tenantId: UUID,
  ): Promise<ODSEntity | null>;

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
  countUnsynced(tenantId: UUID, entityType?: ODSEntityType): Promise<number>;
}
