import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { Incident, LocationOfInterest, ReverseGeofenceIndex } from '../types/database.js';

export interface Database {
  incidents: Incident;
  locations_of_interest: LocationOfInterest;
  reverse_geofence_index: ReverseGeofenceIndex;
}

export class DatabaseService {
  private _db: Kysely<Database>;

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

    this._db = new Kysely<Database>({
      dialect: new PostgresDialect({ pool })
    });
  }

  /**
   * Provides access to the Kysely database instance for executing queries.
   * Use this to perform database operations beyond basic health checks.
   */
  get db(): Kysely<Database> {
    return this._db;
  }

  async healthCheck(): Promise<void> {
    await this._db.selectNoFrom(eb => eb.lit(1).as('health')).execute();
  }

  async close(): Promise<void> {
    await this._db.destroy();
  }
}