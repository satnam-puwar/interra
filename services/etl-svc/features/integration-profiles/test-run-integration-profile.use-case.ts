import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import * as activities from '@infrastructure/temporal/activities';
import { UUID } from '@intterra/shared-domain/value-objects';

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

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
};

/**
 * Helper: Find profile by ID
 */
const findProfile = async (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
) => {
  try {
    return await repository.findById(profileId, tenantId);
  } catch (error) {
    throw new Error(`Failed to find profile: ${error}`);
  }
};

/**
 * Helper: Validate profile for test run
 */
const validateProfileForTestRun = (profile: any) => {
  if (!profile) {
    throw new Error('Integration profile not found');
  }
  if (profile.attributes.type !== 'cloud_pull') {
    throw new Error('Only Cloud Pull profiles support test run functionality');
  }
  if (!profile.attributes.dataSourceType) {
    throw new Error('Data source is not configured for this profile');
  }
  return profile;
};

/**
 * Helper: Get data source config based on type
 */
const getDataSourceConfig = (profile: any) => {
  const dataSourceType = profile.attributes.dataSourceType;
  let config;

  switch (dataSourceType) {
    case 'database':
      config = profile.attributes.dbConfig;
      break;
    case 'web_service':
      config = profile.attributes.webServiceConfig;
      break;
    case 'esri_service':
      config = profile.attributes.esriConfig;
      break;
    case 'file_location':
      config = profile.attributes.fileLocationConfig;
      break;
    default:
      throw new Error(`Unsupported data source type: ${dataSourceType}`);
  }

  if (!config) {
    throw new Error(`Configuration for ${dataSourceType} is missing`);
  }

  return { config, dataSourceType };
};

/**
 * Helper: Fetch data based on source type
 */
const fetchData = async (dataSourceType: string, config: any) => {
  try {
    switch (dataSourceType) {
      case 'database':
        return await activities.fetchFromDatabase(config);
      case 'web_service':
        return await activities.fetchFromWebService(config);
      case 'esri_service':
        return await activities.fetchFromESRIService(config);
      case 'file_location':
        return await activities.fetchFromFileLocation(config);
      default:
        throw new Error(`Unsupported data source type: ${dataSourceType}`);
    }
  } catch (error) {
    throw new Error(`Failed to fetch data: ${error}`);
  }
};

/**
 * Helper: Process fetch result
 */
const processFetchResult = (
  fetchResult: any,
  dataSourceType: string,
  maxRecords: number,
): Response =>
  fetchResult.success
    ? {
        success: true,
        recordCount: fetchResult.recordCount || 0,
        sampleData: (fetchResult.data || []).slice(0, maxRecords),
        dataSourceType,
      }
    : {
        success: false,
        recordCount: 0,
        sampleData: [],
        dataSourceType,
        error: fetchResult.error || 'Failed to fetch data from source',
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

    try {
      const profile = await findProfile(integrationProfileRepository, new UUID(profileId), resolvedTenantId);
      validateProfileForTestRun(profile);

      const { config, dataSourceType } = getDataSourceConfig(profile);
      const fetchResult = await fetchData(dataSourceType, config);

      const result = processFetchResult(fetchResult, dataSourceType, maxRecords);
      logger.info('Test run completed', {
        profileId,
        success: result.success,
        recordCount: result.recordCount,
      });
      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('Test run failed', { profileId, error: errorMessage });
      return {
        success: false,
        recordCount: 0,
        sampleData: [],
        dataSourceType: 'unknown',
        error: errorMessage,
      };
    }
  };
}
