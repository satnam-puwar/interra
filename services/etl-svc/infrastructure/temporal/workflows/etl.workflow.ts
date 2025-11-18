import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

const { fetchFromAPI, storeIncidents, publishIncidentsAvailable } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 minutes',
  retry: {
    initialInterval: '1s',
    backoffCoefficient: 2,
    maximumInterval: '30s',
    maximumAttempts: 3,
  },
});

export interface ETLWorkflowInput {
  profileId: string;
  profileType: string;
  tenantId: string;
  workflowConfigId?: string;
  sourceUrl?: string;
  credentials?: Record<string, unknown>;
  connectionSettings?: Record<string, unknown>;
  destination?: string;
}

export interface ETLWorkflowResult {
  success: boolean;
  itemsProcessed: number;
  errors?: string[];
  completedAt: string;
}

/**
 * ETL Workflow for processing integration profiles
 * Supports both configurable and incidents types
 */
export async function etlWorkflow(input: ETLWorkflowInput): Promise<ETLWorkflowResult> {
  const errors: string[] = [];
  let itemsProcessed = 0;

  try {
    // Handle Incidents type - fetch file from URL and store as warehouse incidents
    if (input.profileType === 'incidents') {
      const sourceUrl = input.sourceUrl || input.connectionSettings?.sourceUrl;
      
      if (!sourceUrl || typeof sourceUrl !== 'string') {
        throw new Error('Source URL is required for incidents integration');
      }

      // Fetch data from the source URL
      const fetchResult = await fetchFromAPI({
        url: sourceUrl,
        method: 'GET',
        headers: buildHeaders(input.credentials),
      });

      if (!fetchResult.success || !fetchResult.data) {
        throw new Error(fetchResult.error || 'Failed to fetch data from source');
      }

      // Parse and transform data to incidents format
      const rawData = fetchResult.data;
      const incidents = parseIncidentsFromData(rawData, input.tenantId, input.profileId);

      if (incidents.length === 0) {
        return {
          success: true,
          itemsProcessed: 0,
          errors: ['No incidents found in source data'],
          completedAt: new Date().toISOString(),
        };
      }

      // Store incidents in warehouse
      const storeResult = await storeIncidents({
        incidents,
        tenantId: input.tenantId,
        workflowConfigId: input.workflowConfigId || input.profileId,
        createdBy: input.profileId, // Use profileId as audit trail
      });

      itemsProcessed = storeResult.storedCount;

      if (storeResult.errors && storeResult.errors.length > 0) {
        errors.push(...storeResult.errors);
      }

      // Publish event that incidents are available
      if (storeResult.storedIncidentIds.length > 0) {
        await publishIncidentsAvailable({
          tenantId: input.tenantId,
          externalSource: input.profileId,
          workflowConfigId: input.workflowConfigId || input.profileId,
          incidentIds: storeResult.storedIncidentIds,
        });
      }
    } 
    // Handle Configurable type (placeholder for future implementation)
    else if (input.profileType === 'configurable') {
      // TODO: Implement configurable integration logic
      // This would use field mappings and transformations
      throw new Error('Configurable integrations not yet implemented');
    }
    else {
      throw new Error(`Unknown profile type: ${input.profileType}`);
    }

    return {
      success: errors.length === 0,
      itemsProcessed,
      errors: errors.length > 0 ? errors : undefined,
      completedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      itemsProcessed,
      errors: [error instanceof Error ? error.message : 'Unknown error occurred'],
      completedAt: new Date().toISOString(),
    };
  }
}

/**
 * Build HTTP headers from credentials
 */
function buildHeaders(credentials?: Record<string, unknown>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (credentials) {
    if (credentials.apiKey && typeof credentials.apiKey === 'string') {
      headers['X-API-Key'] = credentials.apiKey;
    }
    if (credentials.authorization && typeof credentials.authorization === 'string') {
      headers['Authorization'] = credentials.authorization;
    }
  }

  return headers;
}

/**
 * Parse raw data into incidents format
 * Expects data to be an array of incident objects or a single object with an incidents array
 */
function parseIncidentsFromData(
  data: unknown,
  tenantId: string,
  externalSource: string,
): Array<{
  externalId: string;
  externalSource: string;
  tenantId: string;
  incidentNumber?: string | null;
  description?: string | null;
  status?: string | null;
  location?: { type: 'Point'; coordinates: [number, number] } | null;
  occurredAt?: Date | null;
  rawData: Record<string, unknown>;
}> {
  let incidents: unknown[] = [];

  // Handle different data formats
  if (Array.isArray(data)) {
    incidents = data;
  } else if (data && typeof data === 'object' && 'incidents' in data) {
    const incidentsData = (data as { incidents: unknown }).incidents;
    if (Array.isArray(incidentsData)) {
      incidents = incidentsData;
    }
  } else if (data && typeof data === 'object') {
    // Single incident object
    incidents = [data];
  }

  return incidents
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, index) => {
      // Extract common incident fields
      const externalId = String(item.id || item.externalId || item.incidentId || `incident-${index}`);
      const incidentNumber = item.incidentNumber ? String(item.incidentNumber) : externalId;
      const description = item.description ? String(item.description) : null;
      const status = item.status ? String(item.status) : 'unknown';

      // Parse location if available
      let location: { type: 'Point'; coordinates: [number, number] } | null = null;
      if (item.latitude && item.longitude) {
        location = {
          type: 'Point',
          coordinates: [Number(item.longitude), Number(item.latitude)],
        };
      } else if (item.location && typeof item.location === 'object') {
        const loc = item.location as Record<string, unknown>;
        if (loc.lat && loc.lon) {
          location = {
            type: 'Point',
            coordinates: [Number(loc.lon), Number(loc.lat)],
          };
        }
      }

      // Parse occurred at date
      let occurredAt: Date | null = null;
      if (item.occurredAt) {
        occurredAt = new Date(String(item.occurredAt));
      } else if (item.timestamp) {
        occurredAt = new Date(String(item.timestamp));
      } else if (item.createdAt) {
        occurredAt = new Date(String(item.createdAt));
      }

      return {
        externalId,
        externalSource,
        tenantId,
        incidentNumber,
        description,
        status,
        location,
        occurredAt,
        rawData: item,
      };
    });
}
