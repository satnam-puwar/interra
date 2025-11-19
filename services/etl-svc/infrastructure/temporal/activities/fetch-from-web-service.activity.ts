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

/**
 * Fetch data from a web service (REST or SOAP)
 */
export async function fetchFromWebService(
  config: WebServiceFetchConfig,
): Promise<WebServiceFetchResult> {
  const context = Context.current();
  context.log.info('Fetching data from web service', { 
    serviceType: config.serviceType,
    endpointUrl: config.endpointUrl,
  });

  try {
    const headers: Record<string, string> = {
      'Content-Type': config.serviceType === 'soap' ? 'text/xml' : 'application/json',
    };

    // Add authentication headers
    if (config.authMethod === 'basic' && config.credentials?.username && config.credentials?.password) {
      const auth = Buffer.from(`${config.credentials.username}:${config.credentials.password}`).toString('base64');
      headers['Authorization'] = `Basic ${auth}`;
    } else if (config.authMethod === 'bearer' && config.credentials?.token) {
      headers['Authorization'] = `Bearer ${config.credentials.token}`;
    } else if (config.authMethod === 'apiKey' && config.credentials?.apiKey) {
      const headerName = config.credentials.apiKeyHeader || 'X-API-Key';
      headers[headerName] = config.credentials.apiKey;
    }

    // Build URL with query params
    let url = config.endpointUrl;
    if (config.queryParams && Object.keys(config.queryParams).length > 0) {
      const params = new URLSearchParams(config.queryParams);
      url += `?${params.toString()}`;
    }

    const requestOptions: RequestInit = {
      method: config.requestBody ? 'POST' : 'GET',
      headers,
    };

    if (config.requestBody) {
      requestOptions.body = config.requestBody;
    }

    const response = await fetch(url, requestOptions);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    let data: unknown;
    const contentType = response.headers.get('content-type');
    
    if (contentType?.includes('application/json')) {
      data = await response.json();
    } else if (contentType?.includes('text/xml') || contentType?.includes('application/xml')) {
      // For SOAP/XML responses, you'd parse XML here
      const text = await response.text();
      // TODO: Implement XML parsing (e.g., using fast-xml-parser)
      data = { rawXml: text };
    } else {
      const text = await response.text();
      data = { rawData: text };
    }

    // Normalize data to array format
    let records: Record<string, unknown>[];
    if (Array.isArray(data)) {
      records = data;
    } else if (typeof data === 'object' && data !== null) {
      // Check common array wrapper properties
      const dataObj = data as Record<string, unknown>;
      if (dataObj.data && Array.isArray(dataObj.data)) {
        records = dataObj.data;
      } else if (dataObj.results && Array.isArray(dataObj.results)) {
        records = dataObj.results;
      } else if (dataObj.items && Array.isArray(dataObj.items)) {
        records = dataObj.items;
      } else {
        records = [dataObj];
      }
    } else {
      records = [];
    }

    context.log.info('Successfully fetched data from web service', { 
      recordCount: records.length 
    });

    return {
      success: true,
      data: records,
      recordCount: records.length,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown web service error';
    context.log.error('Failed to fetch data from web service', { error: errorMessage });
    
    return {
      success: false,
      data: [],
      recordCount: 0,
      error: errorMessage,
    };
  }
}
