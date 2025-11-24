import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

// Fetch activities don't need dependency injection
const { fetchFromDatabase, fetchFromWebService, fetchFromESRIService, fetchFromFileLocation } = proxyActivities<
  typeof activities
>({
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumInterval: '1m',
    maximumAttempts: 3,
  },
});

// Store activity needs ODS repository injection - worker will bind it with context
// Type as single-parameter function since worker handles dependency injection
const { ingestEntitiesToODS } = proxyActivities<{
  ingestEntitiesToODS(config: activities.IngestEntitiesToODSConfig): Promise<activities.IngestEntitiesToODSResult>;
}>({
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumInterval: '1m',
    maximumAttempts: 3,
  },
});

export interface CloudPullWorkflowInput {
  profileId: string;
  profileName: string;
  tenantId: string;
  createdBy: string; // User UUID for audit trail
  dataSourceType: 'database' | 'web_service' | 'esri_service' | 'file_location';
  dataSourceConfig:
    | activities.DatabaseFetchConfig
    | activities.WebServiceFetchConfig
    | activities.ESRIServiceFetchConfig
    | activities.FileLocationFetchConfig;
}

export interface CloudPullWorkflowResult {
  success: boolean;
  recordsFetched: number;
  recordsStored: number;
  errors?: string[];
  completedAt: string;
}

/**
 * Cloud Pull Workflow for fetching data from external sources
 * Supports Database, Web Service, ESRI, and File Location data sources
 */
export async function cloudPullWorkflow(input: CloudPullWorkflowInput): Promise<CloudPullWorkflowResult> {
  try {
    // Step 1: Fetch data based on source type
    let fetchResult:
      | activities.DatabaseFetchResult
      | activities.WebServiceFetchResult
      | activities.ESRIServiceFetchResult
      | activities.FileLocationFetchResult;

    switch (input.dataSourceType) {
      case 'database':
        fetchResult = await fetchFromDatabase(input.dataSourceConfig as activities.DatabaseFetchConfig);
        break;
      case 'web_service':
        fetchResult = await fetchFromWebService(input.dataSourceConfig as activities.WebServiceFetchConfig);
        break;
      case 'esri_service':
        fetchResult = await fetchFromESRIService(input.dataSourceConfig as activities.ESRIServiceFetchConfig);
        break;
      case 'file_location':
        fetchResult = await fetchFromFileLocation(input.dataSourceConfig as activities.FileLocationFetchConfig);
        break;
      default:
        throw new Error(`Unsupported data source type: ${input.dataSourceType}`);
    }

    // Step 2: Validate fetch result
    if (!fetchResult.success) {
      return {
        success: false,
        recordsFetched: 0,
        recordsStored: 0,
        errors: [fetchResult.error || `Failed to fetch data from ${input.dataSourceType}`],
        completedAt: new Date().toISOString(),
      };
    }

    // Step 3: Check if data is empty
    const recordsFetched = fetchResult.recordCount || 0;
    const data = (fetchResult.data || []) as Record<string, unknown>[];

    if (recordsFetched === 0 || data.length === 0) {
      return {
        success: true,
        recordsFetched: 0,
        recordsStored: 0,
        errors: ['No data fetched from source'],
        completedAt: new Date().toISOString(),
      };
    }

    // Step 4: Store data in ODS
    const storeResult = await ingestEntitiesToODS({
      entities: data.map((item, index) => ({
        externalId: String((item as any).id || `${input.profileId}-${Date.now()}-${index}`),
        data: item,
      })),
      integrationId: input.profileId, // Integration profile UUID
      createdBy: input.createdBy, // User UUID for audit trail
    });

    if (storeResult.storedCount === 0) {
      return {
        success: false,
        recordsFetched,
        recordsStored: 0,
        errors: storeResult.errors || ['Failed to store data in ODS'],
        completedAt: new Date().toISOString(),
      };
    }

    // Success
    return {
      success: true,
      recordsFetched,
      recordsStored: storeResult.storedCount,
      completedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      recordsFetched: 0,
      recordsStored: 0,
      errors: [error instanceof Error ? error.message : String(error)],
      completedAt: new Date().toISOString(),
    };
  }
}
