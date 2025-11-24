import { Context } from '@temporalio/activity';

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
    const auth = Buffer.from(`${config.credentials.username}:${config.credentials.password}`).toString('base64');
    headers.Authorization = `Basic ${auth}`;
  } else if (config.authMethod === 'bearer' && config.credentials?.token) {
    headers.Authorization = `Bearer ${config.credentials.token}`;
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
async function parseResponse(response: Response): Promise<unknown> {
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
}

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
export async function fetchFromWebService(config: WebServiceFetchConfig): Promise<WebServiceFetchResult> {
  const activity = Context.current();
  activity.log.info('Fetching data from web service', {
    serviceType: config.serviceType,
    endpointUrl: config.endpointUrl,
  });

  try {
    // 1. Build request components
    const url = buildUrl(config.endpointUrl, config.queryParams);
    const headers = buildAuthHeaders(config);
    const method = config.requestBody ? 'POST' : 'GET';
    const body = config.requestBody;

    // 2. Execute fetch request
    const response = await fetch(url, {
      method,
      headers,
      ...(body && { body }),
    });

    if (!response.ok) {
      // Capture full error response for debugging
      let errorBody = '';
      try {
        errorBody = await response.text();
      } catch (e) {
        errorBody = '(unable to read response body)';
      }
      
      const error = new Error(
        `HTTP ${response.status}: ${response.statusText}\n` +
        `Response: ${errorBody.substring(0, 500)}${ errorBody.length > 500 ? '...' : ''}`
      );
      throw error;
    }

    // 3. Parse response
    const data = await parseResponse(response);

    // 4. Normalize to array
    const records = normalizeToArray(data);

    // 5. Create success result
    activity.log.info('Successfully fetched data from web service', {
      recordCount: records.length,
    });
    return createSuccessResult(records);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown web service error';
    activity.log.error('Failed to fetch data from web service', {
      error: errorMessage,
      endpointUrl: config.endpointUrl,
      serviceType: config.serviceType,
      authMethod: config.authMethod,
      queryParams: config.queryParams,
      hasRequestBody: !!config.requestBody,
      stack: error instanceof Error ? error.stack : undefined,
    });
    return createErrorResult(new Error(errorMessage));
  }
}
