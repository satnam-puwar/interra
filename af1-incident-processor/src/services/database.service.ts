import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export class DatabaseService {
  private _db: Kysely<any>;

  constructor() {
    const pool = new Pool({
      connectionString: process.env.PG_CONNECTION_STRING,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });

    this._db = new Kysely({
      dialect: new PostgresDialect({ pool })
    });
  }

  async healthCheck(): Promise<void> {
    await this._db.selectFrom('proximity.incidents').select('incident_id').limit(1).execute();
  }

  async close(): Promise<void> {
    await this._db.destroy();
  }
}