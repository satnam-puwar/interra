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
}

export function buildDatabase(config: DatabaseConfig): DatabaseConnections {
  const pool = new Pool({
    connectionString: config.connectionString,
    max: config.maxConnectionsWrite ?? 20,
    idleTimeoutMillis: config.idleTimeoutMs ?? 30000,
    connectionTimeoutMillis: config.connectionTimeoutMs ?? 10000,
  });

  const db = new Kysely<ProximityDatabase>({
    dialect: new PostgresDialect({ pool }),
    plugins: [new CamelCasePlugin()],
  });

  return { db };
}
