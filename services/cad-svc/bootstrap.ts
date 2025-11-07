import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/shared-domain/mediator';
import type { ServiceConfig } from '@src/config';
// import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
// import pg from 'pg';
import { runtimeUseCases, type Ctx, type Deps, type UseCaseKey, type UseCaseMap } from './features/use-cases';
import { PgDatabaseService } from './infrastructure/services/database/pg-database-service';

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
};

// Create and configure the DI container
export async function createCadServiceContainer({ config }: { config: ServiceConfig }): Promise<CadServiceDIContainer> {
  // Create database connection with PostgreSQL
  // const db = new Kysely<CadDatabase>({
  //   dialect: new PostgresDialect({
  //     pool: new pg.Pool({
  //       connectionString: config.db.pgConnectionString,
  //     }),
  //   }),
  //   plugins: [
  //     new CamelCasePlugin(), // Convert snake_case to camelCase automatically
  //   ],
  // });

  // // Test database connection
  // try {
  //   await db.selectFrom('cad.agencies').selectAll().limit(1).execute();
  //   console.log('✅ Database connection successful');
  // } catch (error) {
  //   console.error('❌ Database connection failed:', error);
  //   throw error;
  // }

  // Create repositories
  const dbService = new PgDatabaseService(true);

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
  };
}
