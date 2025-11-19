import * as activity from '@temporalio/activity';
import type { IWarehouseRepository } from '@domain/repositories/warehouse.repo.interface';
import { WarehouseEntity, type WarehouseEntityType } from '@domain/entities/warehouse-entity.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface IngestEntitiesToWarehouseConfig {
  entities: Array<{
    externalId: string;
    externalSource: string;
    entityType: string;
    entityData: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }>;
  tenantId: string;
  integrationId: string;
  createdBy: string; // UUID string for audit
}

export interface IngestEntitiesToWarehouseResult {
  storedCount: number;
  failed: number;
  storedEntityIds: string[];
  errors?: string[] | undefined;
}

// Activity context with injected dependencies
export interface ActivityContext {
  warehouseRepository?: IWarehouseRepository | undefined;
}

/**
 * Activity: Ingest generic entities to the data warehouse
 * Data will be available for target services to pull via warehouse API or event subscription
 */
export async function ingestEntitiesToWarehouse(
  config: IngestEntitiesToWarehouseConfig,
  context?: ActivityContext,
): Promise<IngestEntitiesToWarehouseResult> {
  activity.log.info('Ingesting entities to warehouse', {
    count: config.entities.length,
    tenantId: config.tenantId,
    integrationId: config.integrationId,
  });

  if (!context?.warehouseRepository) {
    activity.log.error('Warehouse repository not configured - cannot store entities');
    return {
      storedCount: 0,
      failed: config.entities.length,
      storedEntityIds: [],
      errors: ['Warehouse repository not configured'],
    };
  }

  const errors: string[] = [];
  const storedEntityIds: string[] = [];
  const tenantUUID = new UUID(config.tenantId);
  const integrationUUID = new UUID(config.integrationId);
  const createdByUUID = new UUID(config.createdBy);

  try {
    // Map entities to warehouse entities
    const warehouseEntities = config.entities.map(entity => {
      return WarehouseEntity.create(
        {
          tenantId: tenantUUID,
          integrationId: integrationUUID,
          entityType: entity.entityType as WarehouseEntityType,
          externalId: entity.externalId,
          externalSource: entity.externalSource,
          entityData: entity.entityData,
          syncMetadata: entity.metadata ?? {},
          syncedToTargetSvc: false,
          syncedAt: null,
        },
        {
          createdBy: createdByUUID,
          updatedBy: createdByUUID,
        },
      );
    });

    // Save all entities in a batch
    for (const entity of warehouseEntities) {
      try {
        const savedEntity = await context.warehouseRepository.save(entity);
        storedEntityIds.push(savedEntity.id.attributes.value);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        activity.log.error('Failed to store entity', {
          externalId: entity.attributes.externalId,
          error: errorMsg,
        });
        errors.push(`Failed to store entity ${entity.attributes.externalId}: ${errorMsg}`);
      }
    }

    activity.log.info('Entities ingested to warehouse', {
      storedCount: storedEntityIds.length,
      failed: errors.length,
      tenantId: config.tenantId,
    });

    return {
      storedCount: storedEntityIds.length,
      failed: errors.length,
      storedEntityIds,
      ...(errors.length > 0 && { errors }),
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    activity.log.error('Failed to ingest entities to warehouse', { error: errorMsg });
    return {
      storedCount: 0,
      failed: config.entities.length,
      storedEntityIds: [],
      errors: [errorMsg],
    };
  }
}
