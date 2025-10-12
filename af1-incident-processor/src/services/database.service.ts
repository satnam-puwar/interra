import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export class DatabaseService {
  private _db: Kysely<any>;

  constructor() {
    const connectionString = process.env.PG_CONNECTION_STRING;
    if (!connectionString || connectionString.trim() === '') {
      throw new Error('PG_CONNECTION_STRING environment variable is required but not set or empty');
    }

    const pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });

    this._db = new Kysely({
      dialect: new PostgresDialect({ pool })
    });
  }

  async healthCheck(): Promise<void> {
    await this._db.selectNoFrom(eb => eb.lit(1).as('health')).execute();
  }

  async close(): Promise<void> {
    await this._db.destroy();
  }
}