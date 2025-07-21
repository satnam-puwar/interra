// Import necessary types and services
import type { IFusionAuthService, IFusionAuthUserService } from '@domain/interfaces';
import { FusionAuthUserService } from '@app/services/fusionauth-user';
import { FusionAuthService } from '@infrastructure/fusionauth/fusionauth-service';
import type { IntterraCommercialDB } from '@infrastructure/database/database';
import { PgIntterraAdminRepo } from '@infrastructure/repositories';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { runMigrations } from '@infrastructure/database/migrations/migrate';
import pg from 'pg';

// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface IntterraCommercialAPIDIContainer {
    fusionUserService : IFusionAuthUserService;
    fusionAuthServices : IFusionAuthService;

}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createIntterraCommercialAPIContainer(): Promise<IntterraCommercialAPIDIContainer> {

  // Run migrations first (optional - you can also run them separately)
  if (process.env.AUTO_MIGRATE === 'true') {
    console.log('🔄 Auto-migration enabled, running migrations...');
    await runMigrations();
  }

  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.
  const db = new Kysely<IntterraCommercialDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: process.env.PG_CONNECTION_STRING
        // connectionString:'postgresql://postgres:password@localhost:5432/public_users'
      }),
    }),
    plugins: [
      new CamelCasePlugin() // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  // try {
  //   await db.selectFrom('intterra_commercial').selectAll().limit(1).execute();
  //   console.log('✅ Database connection successful');
  // } catch (error) {
  //   console.error('❌ Database connection failed:', error);
  //   throw error;
  // }

  // Create repositories
  // Initialize the user repository using the database connection.

  const intterraAdminRepo = new PgIntterraAdminRepo(db);

  // Create services
  // Initialize the authentication service and user service.

  const fusionAuthServices = new FusionAuthService();
  const fusionUserService = new FusionAuthUserService(fusionAuthServices, intterraAdminRepo);

  // Return configured container
  // Provide the initialized services in the DI container.
  return {
    fusionUserService,
    fusionAuthServices
  };
}