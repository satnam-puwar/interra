import * as activity from '@temporalio/activity';
import type { IEventLogPublisher } from '@intterra/event-log';

export interface PublishEntitiesSyncedConfig {
  tenantId: string;
  integrationId: string;
  destinationService: string; // Target service: 'attachment', 'cad', 'incident'
  entityType: string;
  entityIds: string[];
  externalSource: string;
}

export interface PublishEntitiesSyncedResult {
  success: boolean;
  published: boolean;
  error?: string;
}

// Activity context with injected dependencies
export interface PublishEntitiesSyncedContext {
  eventPublisher?: IEventLogPublisher | undefined;
}

/**
 * Activity: Publish event that entities have been synced to warehouse
 * Target services (attachment-svc, cad-svc, incident-svc) subscribe to this event
 * and pull data from warehouse API based on their service type
 */
export async function publishEntitiesSynced(
  config: PublishEntitiesSyncedConfig,
  context?: PublishEntitiesSyncedContext,
): Promise<PublishEntitiesSyncedResult> {
  activity.log.info('Publishing entities synced event', {
    tenantId: config.tenantId,
    destinationService: config.destinationService,
    entityType: config.entityType,
    entityCount: config.entityIds.length,
  });

  if (!context?.eventPublisher) {
    activity.log.warn('Event publisher not configured - skipping event publish');
    return {
      success: true, // Don't fail the workflow if event publishing is not configured
      published: false,
      error: 'Event publisher not configured',
    };
  }

  try {
    const event = {
      eventType: 'warehouse.entities.synced',
      service: 'etl-svc',
      tenantId: config.tenantId,
      occurredAt: new Date().toISOString(),
      userId: config.tenantId, // Using tenantId as userId context
      payload: {
        integrationId: config.integrationId,
        destinationService: config.destinationService,
        entityType: config.entityType,
        externalSource: config.externalSource,
        entityIds: config.entityIds,
        count: config.entityIds.length,
      },
    };

    await context.eventPublisher.publish(event);

    activity.log.info('Entities synced event published', {
      tenantId: config.tenantId,
      destinationService: config.destinationService,
      count: config.entityIds.length,
    });

    return {
      success: true,
      published: true,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    activity.log.error('Failed to publish entities synced event', { error: errorMsg });

    // Don't fail the workflow - the entities are already in the warehouse
    return {
      success: true,
      published: false,
      error: errorMsg,
    };
  }
}
