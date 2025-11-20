import { proxyActivities } from '@temporalio/workflow';
import { Effect, Match, pipe } from 'effect';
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
 * Fetch data based on data source type using Effect Match pattern
 */
const fetchDataBySourceType = (
  dataSourceType: CloudPullWorkflowInput['dataSourceType'],
  dataSourceConfig: CloudPullWorkflowInput['dataSourceConfig'],
): Promise<
  | activities.DatabaseFetchResult
  | activities.WebServiceFetchResult
  | activities.ESRIServiceFetchResult
  | activities.FileLocationFetchResult
> =>
  Match.value(dataSourceType).pipe(
    Match.when('database', () => fetchFromDatabase(dataSourceConfig as activities.DatabaseFetchConfig)),
    Match.when('web_service', () => fetchFromWebService(dataSourceConfig as activities.WebServiceFetchConfig)),
    Match.when('esri_service', () => fetchFromESRIService(dataSourceConfig as activities.ESRIServiceFetchConfig)),
    Match.when('file_location', () => fetchFromFileLocation(dataSourceConfig as activities.FileLocationFetchConfig)),
    Match.exhaustive,
  );

/**
 * Validate fetch result using Effect pipe
 */
const validateFetchResult = (
  fetchResult:
    | activities.DatabaseFetchResult
    | activities.WebServiceFetchResult
    | activities.ESRIServiceFetchResult
    | activities.FileLocationFetchResult,
  dataSourceType: string,
) =>
  pipe(
    Effect.sync(() => fetchResult),
    Effect.flatMap((result) =>
      result.success
        ? Effect.succeed(result)
        : Effect.fail(new Error(result.error || `Failed to fetch data from ${dataSourceType}`)),
    ),
    Effect.flatMap((result) =>
      result.recordCount && result.recordCount > 0 && result.data && result.data.length > 0
        ? Effect.succeed(result)
        : Effect.succeed({ ...result, isEmpty: true } as const),
    ),
  );

/**
 * Store data in ODS using Effect pipe
 */
const storeData = (
  profileId: string,
  data: unknown[],
) =>
  pipe(
    Effect.tryPromise({
      try: () =>
        ingestEntitiesToODS({
          entities: data.map(item => ({
            externalId: String((item as any).id || crypto.randomUUID()),
            data: item as Record<string, unknown>,
          })),
          integrationId: profileId,
          createdBy: profileId,
        }),
      catch: (error) => new Error(`Failed to store data: ${error}`),
    }),
    Effect.flatMap((storeResult) =>
      storeResult.storedCount > 0
        ? Effect.succeed(storeResult)
        : Effect.fail(new Error('Failed to store data in ODS')),
    ),
  );

/**
 * Create workflow result object
 */
const createWorkflowResult = (
  success: boolean,
  recordsFetched: number,
  recordsStored: number,
  errors: string[] = [],
): CloudPullWorkflowResult => ({
  success,
  recordsFetched,
  recordsStored,
  ...(errors.length > 0 && { errors }),
  completedAt: new Date().toISOString(),
});

/**
 * Cloud Pull Workflow for fetching data from external sources
 * Supports Database, Web Service, ESRI, and File Location data sources
 * Uses Effect for functional workflow composition and error handling
 */
export async function cloudPullWorkflow(input: CloudPullWorkflowInput): Promise<CloudPullWorkflowResult> {
  type FetchResult =
    | activities.DatabaseFetchResult
    | activities.WebServiceFetchResult
    | activities.ESRIServiceFetchResult
    | activities.FileLocationFetchResult;

  // Create Effect program for the entire workflow
  const workflowProgram = pipe(
    // Step 1: Fetch data based on source type
    Effect.tryPromise({
      try: () => fetchDataBySourceType(input.dataSourceType, input.dataSourceConfig),
      catch: (error) => new Error(`Failed to fetch data: ${error}`),
    }),
    // Step 2: Validate fetch result
    Effect.flatMap((fetchResult: FetchResult) => validateFetchResult(fetchResult, input.dataSourceType)),
    // Step 3: Process result - either return early for empty data or continue to store
    Effect.flatMap((validatedResult) => {
      const result = validatedResult as FetchResult & { isEmpty?: boolean };

      if (result.isEmpty) {
        return Effect.succeed(createWorkflowResult(true, 0, 0, ['No data fetched from source']));
      }

      const recordsFetched = result.recordCount || 0;
      const data = (result.data || []) as Record<string, unknown>[];

      // Step 4: Store data in ODS
      return pipe(
        storeData(input.profileId, data),
        Effect.map((storeResult) => createWorkflowResult(true, recordsFetched, storeResult.storedCount)),
      );
    }),
    // Step 5: Handle errors
    Effect.catchAll((error) =>
      Effect.succeed(createWorkflowResult(false, 0, 0, [error instanceof Error ? error.message : String(error)])),
    ),
  );

  // Run the Effect program and return result
  return Effect.runPromise(workflowProgram);
}
