import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export class DatabaseService {
  private _db: Kysely<any>;
  private _readDb: Kysely<any>;

  constructor() {
    if (!process.env.PG_CONNECTION_STRING) {
      throw new Error('PG_CONNECTION_STRING environment variable is required');
    }

    const writePool = new Pool({
      connectionString: process.env.PG_CONNECTION_STRING,
      max: parseInt(process.env.PG_MAX_CONNECTIONS_WRITE || '20'),
      idleTimeoutMillis: parseInt(process.env.PG_IDLE_TIMEOUT_MS || '30000'),
      connectionTimeoutMillis: parseInt(process.env.PG_CONNECTION_TIMEOUT_MS || '10000')
    });

    const readPool = new Pool({
      connectionString: process.env.PG_RO_CONNECTION_STRING ?? process.env.PG_CONNECTION_STRING,
      max: parseInt(process.env.PG_MAX_CONNECTIONS_READ || '10'),
      idleTimeoutMillis: parseInt(process.env.PG_IDLE_TIMEOUT_MS || '30000'),
      connectionTimeoutMillis: parseInt(process.env.PG_CONNECTION_TIMEOUT_MS || '10000')
    });

    this._db = new Kysely({
      dialect: new PostgresDialect({ pool: writePool })
    });

    this._readDb = new Kysely({
      dialect: new PostgresDialect({ pool: readPool })
    });
  }

  get db() {
    return this._db;
  }

  get readDb() {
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
      // Use lightweight schema-agnostic query to verify database connectivity
      await this._db.selectFrom('pg_database').select('datname').limit(1).execute();
      return true;
    } catch (error) {
      console.error('Database health check failed:', error);
      return false;
    }
  }

  async close(): Promise<void> {
    await this._db.destroy();
    await this._readDb.destroy();
  }
}