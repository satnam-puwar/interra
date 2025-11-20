import { Effect, Match, pipe } from 'effect';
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

type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
};

/**
 * Helper: Find profile by ID
 */
const findProfileEffect = (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
) =>
  Effect.tryPromise({
    try: () => repository.findById(profileId, tenantId),
    catch: (error) => new Error(`Failed to find profile: ${error}`),
  });

/**
 * Helper: Validate profile for test run
 */
const validateProfileForTestRun = (profile: any) =>
  pipe(
    Effect.sync(() => profile),
    Effect.flatMap((p) => (p ? Effect.succeed(p) : Effect.fail(new Error('Integration profile not found')))),
    Effect.flatMap((p) =>
      p.attributes.type === 'cloud_pull'
        ? Effect.succeed(p)
        : Effect.fail(new Error('Only Cloud Pull profiles support test run functionality')),
    ),
    Effect.flatMap((p) =>
      p.attributes.dataSourceType
        ? Effect.succeed(p)
        : Effect.fail(new Error('Data source is not configured for this profile')),
    ),
  );

/**
 * Helper: Get data source config based on type
 */
const getDataSourceConfig = (profile: any) =>
  pipe(
    Match.value(profile.attributes.dataSourceType).pipe(
      Match.when('database', () => Effect.succeed(profile.attributes.dbConfig)),
      Match.when('web_service', () => Effect.succeed(profile.attributes.webServiceConfig)),
      Match.when('esri_service', () => Effect.succeed(profile.attributes.esriConfig)),
      Match.when('file_location', () => Effect.succeed(profile.attributes.fileLocationConfig)),
      Match.orElse(() => Effect.fail(new Error(`Unsupported data source type: ${profile.attributes.dataSourceType}`))),
    ),
    Effect.flatMap((config) =>
      config
        ? Effect.succeed({ config, dataSourceType: profile.attributes.dataSourceType })
        : Effect.fail(new Error(`Configuration for ${profile.attributes.dataSourceType} is missing`)),
    ),
  );

/**
 * Helper: Fetch data based on source type
 */
const fetchDataEffect = (dataSourceType: string, config: any) =>
  Effect.tryPromise({
    try: () =>
      Match.value(dataSourceType).pipe(
        Match.when('database', () => activities.fetchFromDatabase(config)),
        Match.when('web_service', () => activities.fetchFromWebService(config)),
        Match.when('esri_service', () => activities.fetchFromESRIService(config)),
        Match.when('file_location', () => activities.fetchFromFileLocation(config)),
        Match.exhaustive,
      ),
    catch: (error) => new Error(`Failed to fetch data: ${error}`),
  });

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

    const program = pipe(
      findProfileEffect(integrationProfileRepository, new UUID(profileId), resolvedTenantId),
      Effect.flatMap(validateProfileForTestRun),
      Effect.flatMap(getDataSourceConfig),
      Effect.flatMap(({ config, dataSourceType }) =>
        pipe(
          fetchDataEffect(dataSourceType, config),
          Effect.map((fetchResult) => {
            const result = processFetchResult(fetchResult, dataSourceType, maxRecords);
            logger.info('Test run completed', {
              profileId,
              success: result.success,
              recordCount: result.recordCount,
            });
            return result;
          }),
        ),
      ),
      Effect.catchAll((error) => {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Test run failed', { profileId, error: errorMessage });
        return Effect.succeed({
          success: false,
          recordCount: 0,
          sampleData: [],
          dataSourceType: 'unknown',
          error: errorMessage,
        });
      }),
    );

    return Effect.runPromise(program);
  };
}
