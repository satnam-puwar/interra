/**
 * Service Layer Definitions using Effect
 *
 * This module defines all service interfaces and their implementations using Effect's
 * Context and Layer APIs for dependency injection and composition.
 */

import { Context, Layer } from 'effect';
import type { Kysely } from 'kysely';
import type { BaseLogger } from 'pino';
import type { ETLDatabase } from '@infrastructure/database/database';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { IEventLogPublisher } from '@intterra/event-log';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

/**
 * Database Service
 */
export class DatabaseService extends Context.Tag('DatabaseService')<
  DatabaseService,
  {
    readonly db: Kysely<ETLDatabase>;
  }
>() {}

/**
 * Logger Service
 */
export class LoggerService extends Context.Tag('LoggerService')<
  LoggerService,
  {
    readonly logger: BaseLogger;
  }
>() {}

/**
 * ODS Repository Service
 */
export class ODSRepositoryService extends Context.Tag('ODSRepositoryService')<
  ODSRepositoryService,
  {
    readonly repository: IODSRepository;
  }
>() {}

/**
 * Integration Profile Repository Service
 */
export class IntegrationProfileRepositoryService extends Context.Tag('IntegrationProfileRepositoryService')<
  IntegrationProfileRepositoryService,
  {
    readonly repository: IIntegrationProfileRepository;
  }
>() {}

/**
 * Authorization Service
 */
export class AuthorizationServiceTag extends Context.Tag('AuthorizationService')<
  AuthorizationServiceTag,
  {
    readonly service: IAuthorizationService;
  }
>() {}

/**
 * Event Log Publisher Service
 */
export class EventLogPublisherService extends Context.Tag('EventLogPublisherService')<
  EventLogPublisherService,
  {
    readonly publisher: IEventLogPublisher;
  }
>() {}

/**
 * Temporal Client Service
 */
export class TemporalClientServiceTag extends Context.Tag('TemporalClientService')<
  TemporalClientServiceTag,
  {
    readonly client: TemporalClientService;
  }
>() {}

/**
 * Configuration Service
 */
export interface ServiceConfig {
  readonly server: {
    readonly port: number;
    readonly nodeEnv: string;
    readonly host: string;
  };
  readonly db: {
    readonly pgConnectionString: string;
  };
  readonly temporal: {
    readonly address: string;
    readonly namespace: string;
    readonly taskQueue: string;
  };
  readonly auth: {
    readonly enabled: boolean;
    readonly skipCasbinForPaths: readonly string[];
    readonly redis: {
      readonly host: string;
      readonly port: number;
      readonly db: number;
    };
  };
}

export class ConfigService extends Context.Tag('ConfigService')<
  ConfigService,
  {
    readonly config: ServiceConfig;
  }
>() {}

/**
 * Helper to create a Layer from a service instance
 */
export const makeDatabaseLayer = (db: Kysely<ETLDatabase>): Layer.Layer<DatabaseService> =>
  Layer.succeed(DatabaseService, { db });

export const makeLoggerLayer = (logger: BaseLogger): Layer.Layer<LoggerService> =>
  Layer.succeed(LoggerService, { logger });

export const makeODSRepositoryLayer = (repository: IODSRepository): Layer.Layer<ODSRepositoryService> =>
  Layer.succeed(ODSRepositoryService, { repository });

export const makeIntegrationProfileRepositoryLayer = (
  repository: IIntegrationProfileRepository,
): Layer.Layer<IntegrationProfileRepositoryService> =>
  Layer.succeed(IntegrationProfileRepositoryService, { repository });

export const makeAuthorizationServiceLayer = (service: IAuthorizationService): Layer.Layer<AuthorizationServiceTag> =>
  Layer.succeed(AuthorizationServiceTag, { service });

export const makeEventLogPublisherLayer = (publisher: IEventLogPublisher): Layer.Layer<EventLogPublisherService> =>
  Layer.succeed(EventLogPublisherService, { publisher });

export const makeTemporalClientLayer = (client: TemporalClientService): Layer.Layer<TemporalClientServiceTag> =>
  Layer.succeed(TemporalClientServiceTag, { client });

export const makeConfigLayer = (config: ServiceConfig): Layer.Layer<ConfigService> =>
  Layer.succeed(ConfigService, { config });
