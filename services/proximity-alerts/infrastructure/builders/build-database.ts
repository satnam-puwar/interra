import type { ProximityDatabase } from '@infrastructure/database/database';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export interface DatabaseConfig {
  connectionString: string;
  readConnectionString?: string | undefined;
  maxConnectionsWrite?: number | undefined;
  maxConnectionsRead?: number | undefined;
  idleTimeoutMs?: number | undefined;
  connectionTimeoutMs?: number | undefined;
}

export interface DatabaseConnections {
  db: Kysely<ProximityDatabase>;
  readDb: Kysely<ProximityDatabase>;
}

export function buildDatabase(config: DatabaseConfig): DatabaseConnections {
  const writePool = new Pool({
    connectionString: config.connectionString,
    max: config.maxConnectionsWrite ?? 20,
    idleTimeoutMillis: config.idleTimeoutMs ?? 30000,
    connectionTimeoutMillis: config.connectionTimeoutMs ?? 10000,
  });

  const readPool = new Pool({
    connectionString: config.readConnectionString ?? config.connectionString,
    max: config.maxConnectionsRead ?? 10,
    idleTimeoutMillis: config.idleTimeoutMs ?? 30000,
    connectionTimeoutMillis: config.connectionTimeoutMs ?? 10000,
  });

  const db = new Kysely<ProximityDatabase>({
    dialect: new PostgresDialect({ pool: writePool }),
    plugins: [new CamelCasePlugin()],
  });

  const readDb = new Kysely<ProximityDatabase>({
    dialect: new PostgresDialect({ pool: readPool }),
    plugins: [new CamelCasePlugin()],
  });

  return { db, readDb };
}
