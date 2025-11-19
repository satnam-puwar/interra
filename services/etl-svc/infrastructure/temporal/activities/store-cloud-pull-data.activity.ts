import { Context } from '@temporalio/activity';
import type { Kysely } from 'kysely';
import type { ETLDatabase } from '@infrastructure/database/database';

export interface StoreCloudPullDataConfig {
  tenantId: string;
  profileId: string;
  profileName: string;
  dataSourceType: string;
  entityType: string; // Entity type to store (perimeter, map_object, fire_hydrant, building)
  data: Record<string, unknown>[];
}

export interface StoreCloudPullDataResult {
  success: boolean;
  storedCount: number;
  entityIds: string[];
  error?: string;
}

export interface ActivityContext {
  db: Kysely<ETLDatabase>;
}

/**
 * Store fetched data in the warehouse
 */
export async function storeCloudPullData(
  config: StoreCloudPullDataConfig,
  context: ActivityContext,
): Promise<StoreCloudPullDataResult> {
  const activityContext = Context.current();
  activityContext.log.info('Storing cloud pull data in warehouse', {
    tenantId: config.tenantId,
    profileId: config.profileId,
    recordCount: config.data.length,
  });

  try {
    const entityIds: string[] = [];
    const timestamp = new Date();

    // Store each record in the warehouse
    for (const record of config.data) {
      const entityId = crypto.randomUUID();
      
      await context.db
        .insertInto('warehouse.entities')
        .values({
          id: entityId,
          tenantId: config.tenantId,
          integrationId: config.profileId,
          entityType: config.entityType as 'perimeter' | 'map_object' | 'fire_hydrant' | 'building',
          externalId: String(record.id || entityId),
          externalSource: config.profileName,
          entityData: JSON.stringify(record),
          syncMetadata: JSON.stringify({
            fetchedAt: timestamp.toISOString(),
            dataSourceType: config.dataSourceType,
          }),
          syncedToTargetSvc: false,
          createdAt: timestamp,
          updatedAt: timestamp,
          createdBy: config.profileId,
          updatedBy: config.profileId,
          isDeleted: false,
        })
        .execute();

      entityIds.push(entityId);
    }

    activityContext.log.info('Successfully stored cloud pull data', {
      storedCount: entityIds.length,
    });

    return {
      success: true,
      storedCount: entityIds.length,
      entityIds,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown storage error';
    activityContext.log.error('Failed to store cloud pull data', { error: errorMessage });

    return {
      success: false,
      storedCount: 0,
      entityIds: [],
      error: errorMessage,
    };
  }
}
