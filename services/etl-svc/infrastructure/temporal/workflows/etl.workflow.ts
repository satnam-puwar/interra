import { proxyActivities } from '@temporalio/workflow';
import { Match } from 'effect';
import type * as activities from '../activities';

// Proxy activities for Cloud Pull data fetching
const {
  fetchFromDatabase,
  fetchFromWebService,
  fetchFromESRIService,
  fetchFromFileLocation,
  storeCloudPullData,
} = proxyActivities<typeof activities>({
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
  profileName?: string;
  dataSourceType?: string;
  dbConfig?: Record<string, unknown>;
  webServiceConfig?: Record<string, unknown>;
  esriConfig?: Record<string, unknown>;
  fileLocationConfig?: Record<string, unknown>;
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
 * Supports cloud_pull and configurable types
 */
export async function etlWorkflow(input: ETLWorkflowInput): Promise<ETLWorkflowResult> {
  let itemsProcessed = 0;

  try {
    // Handle Cloud Pull type
    if (input.profileType === 'cloud_pull') {
      if (!input.dataSourceType) {
        throw new Error('Data source type is required for Cloud Pull profiles');
      }

      let fetchResult: { success: boolean; data?: Record<string, unknown>[]; error?: string; recordCount?: number };

      // Fetch data based on data source type using Effect.Match for type-safe exhaustive pattern matching
      fetchResult = await Match.value(input.dataSourceType).pipe(
        Match.when('database', async () => {
          if (!input.dbConfig) throw new Error('Database config is required');
          return await fetchFromDatabase(input.dbConfig as any);
        }),
        Match.when('web_service', async () => {
          if (!input.webServiceConfig) throw new Error('Web service config is required');
          return await fetchFromWebService(input.webServiceConfig as any);
        }),
        Match.when('esri_service', async () => {
          if (!input.esriConfig) throw new Error('ESRI service config is required');
          return await fetchFromESRIService(input.esriConfig as any);
        }),
        Match.when('file_location', async () => {
          if (!input.fileLocationConfig) throw new Error('File location config is required');
          return await fetchFromFileLocation(input.fileLocationConfig as any);
        }),
        Match.exhaustive
      );

      if (!fetchResult.success || !fetchResult.data) {
        throw new Error(fetchResult.error || 'Failed to fetch data from source');
      }

      if (fetchResult.data.length === 0) {
        return {
          success: true,
          itemsProcessed: 0,
          errors: ['No data found in source'],
          completedAt: new Date().toISOString(),
        };
      }

      itemsProcessed = fetchResult.data.length;

      // Store data in warehouse
      // Note: The activity context (db) is bound in the worker configuration,
      // so we only pass the config parameter even though TypeScript sees 2 params
      const storeResult = await (storeCloudPullData as any)({
        tenantId: input.tenantId,
        profileId: input.profileId,
        profileName: input.profileName || 'unknown',
        dataSourceType: input.dataSourceType,
        data: fetchResult.data,
      });

      if (!storeResult.success) {
        return {
          success: false,
          itemsProcessed,
          errors: [storeResult.error || 'Failed to store data in warehouse'],
          completedAt: new Date().toISOString(),
        };
      }

      // TODO: Emit event that entities are available
      // await publishEntitiesAvailable({
      //   tenantId: input.tenantId,
      //   profileId: input.profileId,
      //   entityIds: storeResult.entityIds,
      // });

      return {
        success: true,
        itemsProcessed: storeResult.storedCount,
        completedAt: new Date().toISOString(),
      };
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
  } catch (error) {
    return {
      success: false,
      itemsProcessed,
      errors: [error instanceof Error ? error.message : 'Unknown error occurred'],
      completedAt: new Date().toISOString(),
    };
  }
}
