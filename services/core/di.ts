/* v8 ignore start */
import type { IUserService } from '@domain/interfaces';
import { UserService } from '@app/services';
import type { CoreDB } from '@infrastructure/database';
import { PgUserRepo } from '@infrastructure/repositories';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

export interface CoreAPIDIContainer {
  userService: IUserService;
}

export async function createCoreAPIContainer(): Promise<CoreAPIDIContainer> {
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

  await db.selectFrom('core.users').selectAll().limit(1).execute();

  // Create repositories
  const userRepo = new PgUserRepo(db);

  // Create services
  const userService = new UserService(userRepo);

  return {
    userService,
  };
}
