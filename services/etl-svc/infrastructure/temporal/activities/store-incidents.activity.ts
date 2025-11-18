import * as activity from '@temporalio/activity';
import type { IIncidentWarehouseRepository } from '@domain/repositories/incident-warehouse.repo.interface';
import { WarehouseIncident } from '@domain/entities/warehouse-incident.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface TransformedIncident {
  externalId: string;
  externalSource: string;
  tenantId: string;
  incidentNumber?: string | null;
  description?: string | null;
  status?: string | null;
  location?: {
    type: 'Point';
    coordinates: [number, number];
  } | null;
  occurredAt?: Date | null;
  rawData: Record<string, unknown>;
}

export interface StoreIncidentsConfig {
  incidents: TransformedIncident[];
  tenantId: string;
  workflowConfigId: string;
  createdBy: string; // UUID string for audit
}

export interface StoreIncidentsResult {
  storedCount: number;
  failed: number;
  storedIncidentIds: string[];
  errors?: string[] | undefined;
}

// Activity context with injected dependencies
export interface ActivityContext {
  incidentWarehouseRepository?: IIncidentWarehouseRepository | undefined;
}

/**
 * Activity: Store transformed incidents to the data warehouse
 * Data will be available for other services to pull via warehouse API
 */
export async function storeIncidents(
  config: StoreIncidentsConfig,
  context?: ActivityContext,
): Promise<StoreIncidentsResult> {
  activity.log.info('Storing incidents to warehouse', {
    count: config.incidents.length,
    tenantId: config.tenantId,
    workflowConfigId: config.workflowConfigId,
  });

  if (!context?.incidentWarehouseRepository) {
    activity.log.error('Incident warehouse repository not configured - cannot store incidents');
    return {
      storedCount: 0,
      failed: config.incidents.length,
      storedIncidentIds: [],
      errors: ['Incident warehouse repository not configured'],
    };
  }

  const errors: string[] = [];
  const storedIncidentIds: string[] = [];
  const tenantUUID = new UUID(config.tenantId);
  const createdByUUID = new UUID(config.createdBy);

  try {
    // Map transformed incidents to warehouse entities
    const entities = config.incidents.map(incident => {
      // Extract location coordinates if available
      const locationLatitude = incident.location?.coordinates?.[1] ?? null;
      const locationLongitude = incident.location?.coordinates?.[0] ?? null;

      return WarehouseIncident.create(
        {
          tenantId: tenantUUID,
          externalId: incident.externalId,
          externalSource: incident.externalSource,
          incidentNumber: incident.incidentNumber ?? incident.externalId, // fallback to externalId
          description: incident.description ?? null,
          status: incident.status ?? 'unknown',
          locationAddress: null, // Address not available in transformed data
          locationLatitude,
          locationLongitude,
          occurredAt: incident.occurredAt ?? new Date(), // fallback to current time
          rawData: incident.rawData,
          syncedToIncidentSvc: false,
          syncedAt: null,
        },
        {
          createdBy: createdByUUID,
          updatedBy: createdByUUID,
        },
      );
    });

    // Bulk save all entities
    const saved = await context.incidentWarehouseRepository.bulkSave(entities);

    // Collect IDs of successfully saved incidents
    saved.forEach(entity => {
      storedIncidentIds.push(entity.id.attributes.value);
    });

    activity.log.info('Incidents stored to warehouse', {
      storedCount: saved.length,
      failed: config.incidents.length - saved.length,
    });

    return {
      storedCount: saved.length,
      failed: config.incidents.length - saved.length,
      storedIncidentIds,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    errors.push(errorMsg);
    activity.log.error('Failed to store incidents to warehouse', { error: errorMsg });

    return {
      storedCount: 0,
      failed: config.incidents.length,
      storedIncidentIds: [],
      errors,
    };
  }
}

