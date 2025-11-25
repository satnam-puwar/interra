import { proxyActivities } from '@temporalio/workflow';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type * as activities from '../activities';
import type { LoadCallsForServiceInput, LoadCallsForServiceOutput } from '@intterra/temporal-contracts/cad';

// ============================================================================
// ETL Activities (run on ETL task queue)
// ============================================================================

// Extract activities - don't need dependency injection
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

// Ingest to ODS activity - needs ODS repository injection (worker will bind it with context)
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

// ============================================================================
// Cross-Service Activities (run on target service task queues)
// ============================================================================

// CAD Service activities
const cadActivities = proxyActivities<{
  loadCallsForService(input: LoadCallsForServiceInput): Promise<LoadCallsForServiceOutput>;
}>({
  taskQueue: TASK_QUEUES.cad,
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumInterval: '1m',
    maximumAttempts: 3,
  },
});

// TODO: Add Incident Service activities when needed
// const incidentActivities = proxyActivities<{ ... }>({
//   taskQueue: TASK_QUEUES.incident,
//   startToCloseTimeout: '10 minutes',
// });

export interface CloudPullWorkflowInput {
  profileId: string;
  profileName: string;
  tenantId: string;
  createdBy: string; // User UUID for audit trail
  targetService?: 'cad' | 'incident' | 'attachment' | null; // Target service for cross-service loading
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
 * Cloud Pull Workflow
 *
 * Orchestrates data extraction from external sources and loading to target services.
 *
 * Flow:
 * 1. Extract data from source (database, web service, ESRI, file location)
 * 2. Based on targetService:
 *    - 'cad': Load to CAD service (cross-service activity)
 *    - 'incident': Load to Incident service (cross-service activity)
 *    - null/undefined: Store in ODS (default behavior)
 *
 * This allows ETL to orchestrate while target services maintain ownership of their data.
 */
export async function cloudPullWorkflow(input: CloudPullWorkflowInput): Promise<CloudPullWorkflowResult> {
  try {
    // ========================================================================
    // Step 1: Extract data from source
    // ========================================================================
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
      default: {
        const exhaustive: never = input.dataSourceType;
        throw new Error(`Unsupported data source type: ${String(exhaustive)}`);
      }
    }

    // ========================================================================
    // Step 2: Validate extraction result
    // ========================================================================
    if (!fetchResult.success) {
      return {
        success: false,
        recordsFetched: 0,
        recordsStored: 0,
        errors: [fetchResult.error ?? `Failed to fetch data from ${input.dataSourceType}`],
        completedAt: new Date().toISOString(),
      };
    }

    const recordsFetched = fetchResult.recordCount ?? 0;
    const data = (fetchResult.data ?? []) as Record<string, unknown>[];

    if (recordsFetched === 0 || (Array.isArray(data) && data.length === 0)) {
      return {
        success: true,
        recordsFetched: 0,
        recordsStored: 0,
        errors: ['No data fetched from source'],
        completedAt: new Date().toISOString(),
      };
    }

    // ========================================================================
    // Step 3: Load data based on target service
    // ========================================================================

    let recordsStored = 0;
    let loadErrors: string[] | undefined;

    if (input.targetService === 'cad') {
      // Load to CAD service (cross-service activity)
      const loadResult = await cadActivities.loadCallsForService({
        calls: data,
        source: input.profileName,
        batchId: `${input.profileId}-${Date.now()}`,
      });

      recordsStored = loadResult.loaded;
      loadErrors = (loadResult.errors as string[] | undefined) ?? undefined;

      if (recordsStored === 0) {
        return {
          success: false,
          recordsFetched,
          recordsStored: 0,
          errors: loadErrors ?? ['Failed to load data to CAD service'],
          completedAt: new Date().toISOString(),
        };
      }
    } else if (input.targetService === 'incident') {
      // TODO: Load to Incident service (cross-service activity)
      // const loadResult = await incidentActivities.loadIncidents({ ... });
      return {
        success: false,
        recordsFetched,
        recordsStored: 0,
        errors: ['Incident service loading not yet implemented'],
        completedAt: new Date().toISOString(),
      };
    } else {
      // Default: Store in ODS (no specific target service)
      const storeResult = await ingestEntitiesToODS({
        entities: data.map((item, index) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const itemAny = item as any;
          return {
            externalId: String(itemAny.id ?? `${input.profileId}-${Date.now()}-${index}`),
            data: item,
          };
        }),
        integrationId: input.profileId,
        createdBy: input.createdBy,
      });

      recordsStored = storeResult.storedCount;
      loadErrors = storeResult.errors;

      if (recordsStored === 0) {
        return {
          success: false,
          recordsFetched,
          recordsStored: 0,
          errors: loadErrors ?? ['Failed to store data in ODS'],
          completedAt: new Date().toISOString(),
        };
      }
    }

    // ========================================================================
    // Step 4: Success
    // ========================================================================
    return {
      success: true,
      recordsFetched,
      recordsStored,
      errors: loadErrors,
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
