import type { IUserService } from '@intterra/application/services';
import { UserService } from '@intterra/application/services';
import { PgUserRepo } from '@intterra/infrastructure/repositories';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { CoreDB } from '@intterra/infrastructure/database/core/database';

export interface CoreAPIDIContainer {
  userService: IUserService;
}

export function createCoreAPIContainer(): CoreAPIDIContainer {
  // Create database connection
  const db = new Kysely<CoreDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        database: 'core',
        user: 'local-admin',
        password: 'local-dev',
        host: 'localhost',
        port: 5432,
      }),
    }),
    plugins: [
      new CamelCasePlugin()
    ],
  });

  // Create repositories
  const userRepo = new PgUserRepo(db);

  // Create services
  const userService = new UserService(userRepo);

  return {
    userService,
  };
}
