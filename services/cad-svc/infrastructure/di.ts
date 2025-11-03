import type { StationAndUnitsDiContainer } from '@domain/di-container.interface';
import type { StationAndUnitDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { getEnvironment } from './config/environment';

// Create and configure the DI container
export async function createStationUnitServiceContainer(): Promise<StationAndUnitsDiContainer> {
  const env = getEnvironment();

  // Create database connection with PostgreSQL
  const db = new Kysely<StationAndUnitDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: env.pgConnectionString,
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectFrom('core.stations').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (env.casbinIgnoreAuthorization) {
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
    db,
  };
}
