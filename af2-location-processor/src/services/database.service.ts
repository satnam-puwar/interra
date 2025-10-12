import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export class DatabaseService {
  private _db: Kysely<any>;
  private _readDb: Kysely<any>;

  constructor() {
    const writePool = new Pool({
      connectionString: process.env.PG_CONNECTION_STRING,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });

    const readPool = new Pool({
      connectionString: process.env.PG_RO_CONNECTION_STRING ?? process.env.PG_CONNECTION_STRING,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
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

  async healthCheck(): Promise<void> {
    await this._db.selectFrom('proximity.incidents').select('incidentId').limit(1).execute();
  }

  async close(): Promise<void> {
    await this._db.destroy();
    await this._readDb.destroy();
  }
}