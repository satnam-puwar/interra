import { proxyActivities } from '@temporalio/workflow';
import { Match } from 'effect';
import type * as activities from '../activities';

// Fetch activities don't need dependency injection
const {
  fetchFromDatabase,
  fetchFromWebService,
  fetchFromESRIService,
  fetchFromFileLocation,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumInterval: '1m',
    maximumAttempts: 3,
  },
});

// Store activity needs database injection - worker will bind it with context
// Type as single-parameter function since worker handles dependency injection
const { storeCloudPullData } = proxyActivities<{
  storeCloudPullData(config: activities.StoreCloudPullDataConfig): Promise<activities.StoreCloudPullDataResult>;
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
  dataSourceType: 'database' | 'web_service' | 'esri_service' | 'file_location';
  entityType: string; // Entity type to store: perimeter, map_object, fire_hydrant, building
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
  const errors: string[] = [];
  let recordsFetched = 0;
  let recordsStored = 0;

  try {
    // Step 1: Fetch data based on source type
    let fetchResult:
      | activities.DatabaseFetchResult
      | activities.WebServiceFetchResult
      | activities.ESRIServiceFetchResult
      | activities.FileLocationFetchResult;

    fetchResult = await Match.value(input.dataSourceType).pipe(
      Match.when('database', async () => await fetchFromDatabase(input.dataSourceConfig as activities.DatabaseFetchConfig)),
      Match.when('web_service', async () => await fetchFromWebService(input.dataSourceConfig as activities.WebServiceFetchConfig)),
      Match.when('esri_service', async () => await fetchFromESRIService(input.dataSourceConfig as activities.ESRIServiceFetchConfig)),
      Match.when('file_location', async () => await fetchFromFileLocation(input.dataSourceConfig as activities.FileLocationFetchConfig)),
      Match.exhaustive
    );

    if (!fetchResult.success) {
      throw new Error(fetchResult.error || `Failed to fetch data from ${input.dataSourceType}`);
    }

    recordsFetched = fetchResult.recordCount || 0;

    // If no data was fetched, return early
    if (recordsFetched === 0 || !fetchResult.data || fetchResult.data.length === 0) {
      return {
        success: true,
        recordsFetched: 0,
        recordsStored: 0,
        errors: ['No data fetched from source'],
        completedAt: new Date().toISOString(),
      };
    }

    // Step 2: Store data in warehouse
    const storeResult = await storeCloudPullData({
      profileId: input.profileId,
      profileName: input.profileName,
      tenantId: input.tenantId,
      dataSourceType: input.dataSourceType,
      entityType: input.entityType,
      data: fetchResult.data,
    });

    if (!storeResult.success) {
      throw new Error(storeResult.error || 'Failed to store data in warehouse');
    }

    recordsStored = storeResult.storedCount;

    // Step 3: Publish event (TODO: implement Service Bus publishing)
    // await publishCloudPullDataAvailable({
    //   tenantId: input.tenantId,
    //   profileId: input.profileId,
    //   profileName: input.profileName,
    //   recordCount: recordsStored,
    //   dataSourceType: input.dataSourceType,
    // });

    return {
      success: true,
      recordsFetched,
      recordsStored,
      ...(errors.length > 0 && { errors }),
      completedAt: new Date().toISOString(),
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      recordsFetched,
      recordsStored,
      errors: [errorMessage, ...errors],
      completedAt: new Date().toISOString(),
    };
  }
}
