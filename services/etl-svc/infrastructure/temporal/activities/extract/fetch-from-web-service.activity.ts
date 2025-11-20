import { Context } from '@temporalio/activity';
import { Effect, pipe } from 'effect';

export interface WebServiceFetchConfig {
  endpointUrl: string;
  serviceType: 'soap' | 'rest';
  authMethod: 'none' | 'basic' | 'bearer' | 'apiKey';
  credentials?: {
    username?: string;
    password?: string;
    token?: string;
    apiKey?: string;
    apiKeyHeader?: string;
  };
  queryParams?: Record<string, string>;
  requestBody?: string;
}

export interface WebServiceFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}

// Helper: Build authentication headers
const buildAuthHeaders = (config: WebServiceFetchConfig): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': config.serviceType === 'soap' ? 'text/xml' : 'application/json',
  };

  if (config.authMethod === 'basic' && config.credentials?.username && config.credentials?.password) {
    const auth = Buffer.from(
      `${config.credentials.username}:${config.credentials.password}`,
    ).toString('base64');
    headers['Authorization'] = `Basic ${auth}`;
  } else if (config.authMethod === 'bearer' && config.credentials?.token) {
    headers['Authorization'] = `Bearer ${config.credentials.token}`;
  } else if (config.authMethod === 'apiKey' && config.credentials?.apiKey) {
    const headerName = config.credentials.apiKeyHeader || 'X-API-Key';
    headers[headerName] = config.credentials.apiKey;
  }

  return headers;
};

// Helper: Build URL with query parameters
const buildUrl = (baseUrl: string, queryParams?: Record<string, string>): string => {
  if (!queryParams || Object.keys(queryParams).length === 0) {
    return baseUrl;
  }
  const params = new URLSearchParams(queryParams);
  return `${baseUrl}?${params.toString()}`;
};

// Helper: Parse response based on content type
const parseResponse = (
  response: Response,
): Effect.Effect<unknown, Error> =>
  Effect.tryPromise({
    try: async () => {
      const contentType = response.headers.get('content-type');

      if (contentType?.includes('application/json')) {
        return await response.json();
      } else if (contentType?.includes('text/xml') || contentType?.includes('application/xml')) {
        const text = await response.text();
        // TODO: Implement XML parsing (e.g., using fast-xml-parser)
        return { rawXml: text };
      } else {
        const text = await response.text();
        return { rawData: text };
      }
    },
    catch: () => new Error('Failed to parse response'),
  });

// Helper: Normalize data to array format
const normalizeToArray = (data: unknown): Record<string, unknown>[] => {
  if (Array.isArray(data)) {
    return data;
  }

  if (typeof data === 'object' && data !== null) {
    const dataObj = data as Record<string, unknown>;
    
    // Check common array wrapper properties
    if (dataObj.data && Array.isArray(dataObj.data)) {
      return dataObj.data;
    }
    if (dataObj.results && Array.isArray(dataObj.results)) {
      return dataObj.results;
    }
    if (dataObj.items && Array.isArray(dataObj.items)) {
      return dataObj.items;
    }
    
    return [dataObj];
  }

  return [];
};

// Helper: Create success result
const createSuccessResult = (records: Record<string, unknown>[]): WebServiceFetchResult => ({
  success: true,
  data: records,
  recordCount: records.length,
});

// Helper: Create error result
const createErrorResult = (error: Error): WebServiceFetchResult => ({
  success: false,
  data: [],
  recordCount: 0,
  error: error.message,
});

/**
 * Fetch data from a web service (REST or SOAP)
 */
export async function fetchFromWebService(
  config: WebServiceFetchConfig,
): Promise<WebServiceFetchResult> {
  const activity = Context.current();
  activity.log.info('Fetching data from web service', {
    serviceType: config.serviceType,
    endpointUrl: config.endpointUrl,
  });

  const fetchEffect = pipe(
    // 1. Build request components
    Effect.sync(() => ({
      url: buildUrl(config.endpointUrl, config.queryParams),
      headers: buildAuthHeaders(config),
      method: config.requestBody ? 'POST' : 'GET',
      body: config.requestBody,
    })),
    // 2. Execute fetch request
    Effect.flatMap(({ url, headers, method, body }) =>
      Effect.tryPromise({
        try: async () => {
          const response = await fetch(url, {
            method,
            headers,
            ...(body && { body }),
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }

          return response;
        },
        catch: (error) =>
          error instanceof Error
            ? error
            : new Error('Unknown error during fetch'),
      }),
    ),
    // 3. Parse response
    Effect.flatMap(parseResponse),
    // 4. Normalize to array
    Effect.map(normalizeToArray),
    // 5. Create success result
    Effect.map((records) => {
      activity.log.info('Successfully fetched data from web service', {
        recordCount: records.length,
      });
      return createSuccessResult(records);
    }),
    // 6. Handle errors
    Effect.catchAll((error) => {
      const errorMessage = error instanceof Error ? error.message : 'Unknown web service error';
      activity.log.error('Failed to fetch data from web service', { error: errorMessage });
      return Effect.succeed(createErrorResult(new Error(errorMessage)));
    }),
  );

  return Effect.runPromise(fetchEffect);
}
