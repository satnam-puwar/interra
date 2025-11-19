import { Context } from '@temporalio/activity';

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

/**
 * Fetch data from ESRI ArcGIS service with pagination support
 */
export async function fetchFromESRIService(
  config: ESRIServiceFetchConfig,
): Promise<ESRIServiceFetchResult> {
  const context = Context.current();
  context.log.info('Fetching data from ESRI service', { 
    endpointUrl: config.endpointUrl,
  });

  try {
    const allRecords: Record<string, unknown>[] = [];
    const pageSize = config.pagingConfig?.pageSize || 1000;
    const maxPages = config.pagingConfig?.maxPages || 100;
    let offset = 0;
    let hasMore = true;
    let pageCount = 0;

    // Get authentication token if needed
    let token: string | undefined;
    if (config.authMethod === 'token' && config.credentials?.username && config.credentials?.password) {
      // TODO: Implement ESRI token generation
      // For now, assume token is in credentials
      token = undefined;
    }

    while (hasMore && pageCount < maxPages) {
      const params = new URLSearchParams({
        f: 'json',
        resultOffset: offset.toString(),
        resultRecordCount: pageSize.toString(),
        ...config.queryParams,
      });

      if (token) {
        params.append('token', token);
      }

      const url = `${config.endpointUrl}/query?${params.toString()}`;
      
      context.log.info('Fetching ESRI page', { 
        page: pageCount + 1, 
        offset, 
        pageSize 
      });

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json() as {
        features?: Array<{ attributes: Record<string, unknown> }>;
        exceededTransferLimit?: boolean;
        error?: { message: string };
      };

      if (result.error) {
        throw new Error(result.error.message);
      }

      const features = result.features || [];
      
      if (features.length === 0) {
        hasMore = false;
        break;
      }

      // Extract attributes from features
      const records = features.map(f => f.attributes);
      allRecords.push(...records);

      // Check if there are more records
      hasMore = result.exceededTransferLimit === true || features.length === pageSize;
      offset += features.length;
      pageCount++;

      context.log.info('ESRI page fetched', { 
        pageRecords: features.length,
        totalRecords: allRecords.length,
      });
    }

    context.log.info('Successfully fetched all data from ESRI service', { 
      recordCount: allRecords.length,
      pageCount,
    });

    return {
      success: true,
      data: allRecords,
      recordCount: allRecords.length,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown ESRI service error';
    context.log.error('Failed to fetch data from ESRI service', { error: errorMessage });
    
    return {
      success: false,
      data: [],
      recordCount: 0,
      error: errorMessage,
    };
  }
}
