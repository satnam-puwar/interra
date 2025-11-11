import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/shared-domain/mediator';
import type { ServiceConfig } from '@src/config';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { runtimeUseCases, type Ctx, type Deps, type UseCaseKey, type UseCaseMap } from './features/use-cases';
import { PgStationRepository } from './infrastructure/repositories/pg-station-repo';
import type { IStationRepository } from '@domain/repositories/station.repo.interface';
import { PgDatabaseService } from './infrastructure/services/database/pg-database-service';
import type { CadDatabase } from './infrastructure/database/database';

/** Concrete mediator type for this service. */
export type CadServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): CadServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}

export type CadServiceDIContainer = Deps & {
  authorizationService: IAuthorizationService;
  stationRepository: IStationRepository;
};

// Create and configure the DI container
export async function createCadServiceContainer({ config }: { config: ServiceConfig }): Promise<CadServiceDIContainer> {
  // Create database connection with PostgreSQL
  const db = new Kysely<CadDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: config.db.pgConnectionString,
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  try {
    await db.selectFrom('cad_core.regions').selectAll().limit(1).execute();
    console.log('✅ Database connection established');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create repositories
  const dbService = new PgDatabaseService(db);
  const stationRepository: IStationRepository = new PgStationRepository(db);

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (config.auth.casbinIgnoreAuthorization === true) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  // Return configured container
  return {
    authorizationService,
    dbService,
    stationRepository,
  };
}
