import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type { EnvironmentConfig } from '@infrastructure/config/environment';

export function buildDb(env: EnvironmentConfig): Kysely<ProximityDatabase> {
  return new Kysely<ProximityDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: env.pgConnectionString,
        max: env.pgMaxConnectionsWrite,
        idleTimeoutMillis: env.pgIdleTimeoutMs,
        connectionTimeoutMillis: env.pgConnectionTimeoutMs,
      }),
    }),
    plugins: [new CamelCasePlugin()],
  });
}
