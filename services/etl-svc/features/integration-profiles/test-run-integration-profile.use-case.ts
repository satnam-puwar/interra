import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import * as activities from '@infrastructure/temporal/activities';

export const key = 'integration-profile.test-run' as const;

export type Request = {
  profileId: string;
  maxRecords?: number;
};

export type Response = {
  success: boolean;
  recordCount: number;
  sampleData: Record<string, unknown>[];
  dataSourceType: string;
  error?: string;
};

type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
};

/**
 * Test Run Integration Profile Use Case
 * Executes a test fetch from the configured data source without storing data
 * Returns a preview of records for validation
 */
export class TestRunIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { logger, resolvedTenantId } = ctx;
    const { integrationProfileRepository } = this.deps;
    const { profileId, maxRecords = 10 } = request;

    logger.info('Test run integration profile', { profileId, maxRecords });

    // Fetch the integration profile
    const profile = await integrationProfileRepository.findById(
      { value: profileId } as any, // UUID wrapper
      resolvedTenantId,
    );

    if (!profile) {
      throw new Error(`Integration profile ${profileId} not found`);
    }

    // Only Cloud Pull profiles can be test run
    if (profile.attributes.type !== 'cloud_pull') {
      throw new Error('Only Cloud Pull profiles support test run functionality');
    }

    // Ensure data source is configured
    const { dataSourceType, dbConfig, webServiceConfig, esriConfig, fileLocationConfig } = profile.attributes;
    
    if (!dataSourceType) {
      throw new Error('Data source is not configured for this profile');
    }

    // Get the appropriate config based on source type
    let dataSourceConfig:
      | activities.DatabaseFetchConfig
      | activities.WebServiceFetchConfig
      | activities.ESRIServiceFetchConfig
      | activities.FileLocationFetchConfig
      | null = null;

    switch (dataSourceType) {
      case 'database':
        dataSourceConfig = dbConfig as activities.DatabaseFetchConfig;
        break;
      case 'web_service':
        dataSourceConfig = webServiceConfig as activities.WebServiceFetchConfig;
        break;
      case 'esri_service':
        dataSourceConfig = esriConfig as activities.ESRIServiceFetchConfig;
        break;
      case 'file_location':
        dataSourceConfig = fileLocationConfig as activities.FileLocationFetchConfig;
        break;
    }

    if (!dataSourceConfig) {
      throw new Error(`Configuration for ${dataSourceType} is missing`);
    }

    try {
      // Execute the appropriate fetch activity based on data source type
      let fetchResult:
        | activities.DatabaseFetchResult
        | activities.WebServiceFetchResult
        | activities.ESRIServiceFetchResult
        | activities.FileLocationFetchResult;

      switch (dataSourceType) {
        case 'database':
          fetchResult = await activities.fetchFromDatabase(dataSourceConfig as activities.DatabaseFetchConfig);
          break;
        case 'web_service':
          fetchResult = await activities.fetchFromWebService(dataSourceConfig as activities.WebServiceFetchConfig);
          break;
        case 'esri_service':
          fetchResult = await activities.fetchFromESRIService(dataSourceConfig as activities.ESRIServiceFetchConfig);
          break;
        case 'file_location':
          fetchResult = await activities.fetchFromFileLocation(
            dataSourceConfig as activities.FileLocationFetchConfig,
          );
          break;
        default:
          throw new Error(`Unsupported data source type: ${dataSourceType}`);
      }

      if (!fetchResult.success) {
        return {
          success: false,
          recordCount: 0,
          sampleData: [],
          dataSourceType,
          error: fetchResult.error || 'Failed to fetch data from source',
        };
      }

      // Limit the number of records returned
      const sampleData = (fetchResult.data || []).slice(0, maxRecords);

      logger.info('Test run completed successfully', {
        profileId,
        recordCount: fetchResult.recordCount,
        sampleSize: sampleData.length,
      });

      return {
        success: true,
        recordCount: fetchResult.recordCount || 0,
        sampleData,
        dataSourceType,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('Test run failed', { profileId, error: errorMessage });
      return {
        success: false,
        recordCount: 0,
        sampleData: [],
        dataSourceType,
        error: errorMessage,
      };
    }
  };
}
