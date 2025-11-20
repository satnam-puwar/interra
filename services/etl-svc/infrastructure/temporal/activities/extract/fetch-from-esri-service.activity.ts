import { Context } from '@temporalio/activity';
import { Effect, pipe } from 'effect';

export interface ESRIServiceFetchConfig {
  endpointUrl: string;
  authMethod: 'none' | 'token' | 'oauth';
  credentials?: {
    username?: string;
    password?: string;
    clientId?: string;
    clientSecret?: string;
  };
  queryParams?: Record<string, string>;
  pagingConfig?: {
    pageSize: number;
    maxPages?: number;
  };
}

export interface ESRIServiceFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}

type ESRIResponse = {
  features?: Array<{ attributes: Record<string, unknown> }>;
  exceededTransferLimit?: boolean;
  error?: { message: string };
};

// Helper: Build query URL
const buildQueryUrl = (
  baseUrl: string,
  offset: number,
  pageSize: number,
  queryParams?: Record<string, string>,
  token?: string,
): string => {
  const params = new URLSearchParams({
    f: 'json',
    resultOffset: offset.toString(),
    resultRecordCount: pageSize.toString(),
    ...queryParams,
  });

  if (token) {
    params.append('token', token);
  }

  return `${baseUrl}/query?${params.toString()}`;
};

// Helper: Fetch single page
const fetchPage = (
  url: string,
  pageNumber: number,
  offset: number,
  pageSize: number,
  activity: Context,
): Effect.Effect<ESRIResponse, Error> =>
  Effect.tryPromise({
    try: async () => {
      activity.log.info('Fetching ESRI page', {
        page: pageNumber,
        offset,
        pageSize,
      });

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return (await response.json()) as ESRIResponse;
    },
    catch: (error) =>
      error instanceof Error ? error : new Error('Failed to fetch ESRI page'),
  });

// Helper: Extract records from response
const extractRecords = (response: ESRIResponse): Effect.Effect<Record<string, unknown>[], Error> => {
  if (response.error) {
    return Effect.fail(new Error(response.error.message));
  }

  const features = response.features || [];
  const records = features.map((f) => f.attributes);
  return Effect.succeed(records);
};

// Helper: Check if more pages exist
const hasMorePages = (response: ESRIResponse, pageSize: number): boolean => {
  const features = response.features || [];
  return response.exceededTransferLimit === true || features.length === pageSize;
};

// Recursive page fetcher
type PageFetchState = {
  allRecords: Record<string, unknown>[];
  offset: number;
  pageCount: number;
};

const fetchAllPages = (
  config: ESRIServiceFetchConfig,
  token: string | undefined,
  state: PageFetchState,
  maxPages: number,
  pageSize: number,
  activity: Context,
): Effect.Effect<PageFetchState, Error> => {
  if (state.pageCount >= maxPages) {
    return Effect.succeed(state);
  }

  const url = buildQueryUrl(
    config.endpointUrl,
    state.offset,
    pageSize,
    config.queryParams,
    token,
  );

  return pipe(
    fetchPage(url, state.pageCount + 1, state.offset, pageSize, activity),
    Effect.flatMap((response) =>
      pipe(
        extractRecords(response),
        Effect.map((records) => {
          activity.log.info('ESRI page fetched', {
            pageRecords: records.length,
            totalRecords: state.allRecords.length + records.length,
          });

          const newState: PageFetchState = {
            allRecords: [...state.allRecords, ...records],
            offset: state.offset + records.length,
            pageCount: state.pageCount + 1,
          };

          // Check if we should continue
          if (records.length === 0 || !hasMorePages(response, pageSize)) {
            return newState;
          }

          return newState;
        }),
        Effect.flatMap((newState) => {
          // Continue fetching if we got records and there might be more
          if (
            newState.offset > state.offset &&
            newState.pageCount < maxPages &&
            (newState.allRecords.length - state.allRecords.length) === pageSize
          ) {
            return fetchAllPages(config, token, newState, maxPages, pageSize, activity);
          }
          return Effect.succeed(newState);
        }),
      ),
    ),
  );
};

// Helper: Create success result
const createSuccessResult = (
  records: Record<string, unknown>[],
): ESRIServiceFetchResult => ({
  success: true,
  data: records,
  recordCount: records.length,
});

// Helper: Create error result
const createErrorResult = (error: Error): ESRIServiceFetchResult => ({
  success: false,
  data: [],
  recordCount: 0,
  error: error.message,
});

/**
 * Fetch data from ESRI ArcGIS service with pagination support
 */
export async function fetchFromESRIService(
  config: ESRIServiceFetchConfig,
): Promise<ESRIServiceFetchResult> {
  const activity = Context.current();
  activity.log.info('Fetching data from ESRI service', {
    endpointUrl: config.endpointUrl,
  });

  const pageSize = config.pagingConfig?.pageSize || 1000;
  const maxPages = config.pagingConfig?.maxPages || 100;

  const fetchEffect = pipe(
    // 1. Get authentication token if needed (placeholder for now)
    Effect.sync(() => {
      // TODO: Implement ESRI token generation
      return undefined as string | undefined;
    }),
    // 2. Fetch all pages recursively
    Effect.flatMap((token) =>
      fetchAllPages(
        config,
        token,
        { allRecords: [], offset: 0, pageCount: 0 },
        maxPages,
        pageSize,
        activity,
      ),
    ),
    // 3. Create success result
    Effect.map(({ allRecords, pageCount }) => {
      activity.log.info('Successfully fetched all data from ESRI service', {
        recordCount: allRecords.length,
        pageCount,
      });
      return createSuccessResult(allRecords);
    }),
    // 4. Handle errors
    Effect.catchAll((error) => {
      const errorMessage = error instanceof Error ? error.message : 'Unknown ESRI service error';
      activity.log.error('Failed to fetch data from ESRI service', { error: errorMessage });
      return Effect.succeed(createErrorResult(new Error(errorMessage)));
    }),
  );

  return Effect.runPromise(fetchEffect);
}
