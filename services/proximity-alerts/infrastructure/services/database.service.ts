import type { IDatabaseService } from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'database' },
});

export class DatabaseService implements IDatabaseService {
  private readonly _db!: Kysely<ProximityDatabase>;
  private readonly _readDb!: Kysely<ProximityDatabase>;

  constructor(
    connectionString: string,
    readConnectionString?: string,
    maxConnectionsWrite: number = 20,
    maxConnectionsRead: number = 10,
    idleTimeoutMs: number = 30000,
    connectionTimeoutMs: number = 10000,
  ) {
    const { db, readDb } = DatabaseService.buildClients(
      connectionString,
      readConnectionString,
      maxConnectionsWrite,
      maxConnectionsRead,
      idleTimeoutMs,
      connectionTimeoutMs,
    );
    this._db = db;
    this._readDb = readDb;
  }

  private static buildClients(
    connectionString: string,
    readConnectionString: string | undefined,
    maxConnectionsWrite: number,
    maxConnectionsRead: number,
    idleTimeoutMs: number,
    connectionTimeoutMs: number,
  ): { db: Kysely<ProximityDatabase>; readDb: Kysely<ProximityDatabase> } {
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

  // Keep getters for internal infra usage; not part of domain port
  get db(): Kysely<ProximityDatabase> {
    return this._db;
  }

  get readDb(): Kysely<ProximityDatabase> {
    return this._readDb;
  }

  async initialize(): Promise<void> {
    const ok = await this.healthCheck();
    if (!ok) {
      throw new Error('Database initialization failed');
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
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
