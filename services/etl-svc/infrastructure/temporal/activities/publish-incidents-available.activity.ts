import * as activity from '@temporalio/activity';
import type { ServiceBusPublisher } from '@infrastructure/messaging/service-bus-publisher';

export interface PublishIncidentsAvailableConfig {
  tenantId: string;
  workflowConfigId: string;
  externalSource: string;
  incidentIds: string[];
}

export interface PublishIncidentsAvailableResult {
  success: boolean;
  published: boolean;
  error?: string;
}

// Activity context with injected dependencies
export interface PublishIncidentsAvailableContext {
  eventPublisher?: ServiceBusPublisher<unknown> | undefined;
}

/**
 * Activity: Publish event that incidents are available in the warehouse
 * Other services (like incident-svc) subscribe to this event and pull data from warehouse API
 */
export async function publishIncidentsAvailable(
  config: PublishIncidentsAvailableConfig,
  context?: PublishIncidentsAvailableContext,
): Promise<PublishIncidentsAvailableResult> {
  activity.log.info('Publishing incidents available event', {
    tenantId: config.tenantId,
    externalSource: config.externalSource,
    incidentCount: config.incidentIds.length,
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
      eventType: 'warehouse.incidents.available',
      tenantId: config.tenantId,
      workflowConfigId: config.workflowConfigId,
      externalSource: config.externalSource,
      incidentIds: config.incidentIds,
      count: config.incidentIds.length,
      timestamp: new Date().toISOString(),
    };

    await context.eventPublisher.publish(event, {
      tenantId: config.tenantId,
      messageType: 'warehouse.incidents.available',
    });

    activity.log.info('Incidents available event published', {
      tenantId: config.tenantId,
      count: config.incidentIds.length,
    });

    return {
      success: true,
      published: true,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    activity.log.error('Failed to publish incidents available event', { error: errorMsg });

    // Don't fail the workflow - the incidents are already in the warehouse
    return {
      success: true,
      published: false,
      error: errorMsg,
    };
  }
}
