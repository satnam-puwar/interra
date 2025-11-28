/**
 * Bootstrap & Dependency Injection
 *
 * This file creates and wires up all service dependencies.
 * Currently provides minimal setup for skeleton (PR #1).
 * Will be extended in PR #2 with database and repositories.
 * Will be extended in PR #3 with full use case registration.
 */

import { TemporalClientService } from '@infrastructure/temporal/temporal-client.service';
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import {
  createEventLogPublisher,
  createEventPublisherMiddleware,
  getEventLogClientConfig,
  type Ctx,
  type IEventLogPublisher,
} from '@intterra/event-log';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';
import { runtimeUseCases, type Deps as UseCaseDeps, type UseCaseKey, type UseCaseMap } from './features/use-cases';

export type ETLServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export type Deps = UseCaseDeps & { eventLogPublisher: IEventLogPublisher };

export function buildMediator(deps: Deps): ETLServiceMediator {
  const useCases = runtimeUseCases(deps);
  const { eventLogPublisher } = deps;
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [
      createLoggingMiddleware(),
      createTimingMiddleware(),
      createEventPublisherMiddleware({
        publisher: eventLogPublisher,
        logPublishErrors: true,
        throwOnPublishError: true,
      }),
    ],
  });
}

/**
 * DI Container Interface
 * Will be extended in PR #2 with database and repositories
 */
export interface ETLServiceDIContainer extends Deps {
  authorizationService: IAuthorizationService;
  eventLogPublisher: IEventLogPublisher;
  temporalClient: ITemporalClient;
  // PR #2 will add:
  // db: Kysely<ETLDatabase>;
  // odsRepository: IODSRepository;
  // integrationProfileRepository: IIntegrationProfileRepository;
  // fieldMappingRepository: IFieldMappingRepository;
  // transformationRepository: ITransformationRepository;
}

/**
 * Create Authorization Service
 */
async function createAuthorizationService(config: ServiceConfig, logger: BaseLogger): Promise<IAuthorizationService> {
  if (!config.auth.enabled) {
    logger.info('⚠️  Authorization service disabled (AlwaysTrue)');
    return buildAlwaysTrueAuthorizationService();
  }

  try {
    const enforcerOptions = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerOptions);
    const authService = await buildCasbinAuthorizationService(enforcer);
    logger.info('✅ Authorization service enabled (Casbin)');
    return authService;
  } catch (error) {
    throw new Error(`Failed to build authorization service: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Create Event Publisher
 */
async function createEventPublisher(): Promise<IEventLogPublisher> {
  try {
    const config = getEventLogClientConfig();
    return await createEventLogPublisher(config);
  } catch (error) {
    throw new Error(`Failed to create event publisher: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Create Temporal Client
 */
async function createTemporalClient(config: ServiceConfig, logger: BaseLogger): Promise<ITemporalClient> {
  const temporalClient = new TemporalClientService(config, logger);

  try {
    await temporalClient.connect();
    logger.info('✅ Temporal client connected');
  } catch (error) {
    logger.error('❌ Failed to connect Temporal client:', error);
    // Continue without throwing - temporal connection is not critical for startup
  }

  return temporalClient;
}

/**
 * Create all services and compose them into DI container
 *
 * PR #2 will add database connection and repository creation
 * PR #3 will add full use case dependency wiring
 */
export async function createServiceLayers(config: ServiceConfig, logger: BaseLogger): Promise<ETLServiceDIContainer> {
  // Create all services in parallel where possible
  const [authorizationService, eventLogPublisher, temporalClient] = await Promise.all([
    createAuthorizationService(config, logger),
    createEventPublisher(),
    createTemporalClient(config, logger),
  ]);

  // Return DI container
  // PR #2 will add database and repository instances here
  return {
    authorizationService,
    eventLogPublisher,
    temporalClient,
  } satisfies ETLServiceDIContainer;
}
