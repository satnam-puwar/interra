import type { IDatabaseService } from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'database' },
});

export class DatabaseService implements IDatabaseService {
  private readonly _db: Kysely<ProximityDatabase>;
  private readonly _readDb: Kysely<ProximityDatabase>;

  constructor(
    connectionString: string,
    readConnectionString?: string,
    maxConnectionsWrite: number = 20,
    maxConnectionsRead: number = 10,
    idleTimeoutMs: number = 30000,
    connectionTimeoutMs: number = 10000,
  ) {
    const writePool = new Pool({
      connectionString,
      max: maxConnectionsWrite,
      idleTimeoutMillis: idleTimeoutMs,
      connectionTimeoutMillis: connectionTimeoutMs,
    });

    const readPool = new Pool({
      connectionString: readConnectionString ?? connectionString,
      max: maxConnectionsRead,
      idleTimeoutMillis: idleTimeoutMs,
      connectionTimeoutMillis: connectionTimeoutMs,
    });

    this._db = new Kysely({
      dialect: new PostgresDialect({ pool: writePool }),
    });

    this._readDb = new Kysely({
      dialect: new PostgresDialect({ pool: readPool }),
    });
  }

  get db(): Kysely<ProximityDatabase> {
    return this._db;
  }

  get readDb(): Kysely<ProximityDatabase> {
    return this._readDb;
  }

  /**
   * Performs a health check on the database connection.
   * Uses a lightweight schema-agnostic query to verify connectivity.
   *
   * @returns Promise<boolean> - true if database is healthy, false otherwise
   * @throws Never throws - all errors are caught and logged
   */
  async healthCheck(): Promise<boolean> {
    try {
      // Lightweight schema-agnostic query to verify connectivity
      await this._db.selectNoFrom(eb => eb.val(1).as('ok')).executeTakeFirst();
      await this._readDb.selectNoFrom(eb => eb.val(1).as('ok')).executeTakeFirst();
      return true;
    } catch (error) {
      logger.error({ error }, 'Database health check failed');
      return false;
    }
  }

  async close(): Promise<void> {
    await this._db.destroy();
    await this._readDb.destroy();
  }
}
