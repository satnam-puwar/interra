import type { IDatabaseService } from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import type { Kysely } from 'kysely';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'database' },
});

export class DatabaseService implements IDatabaseService {
  constructor(
    private readonly _db: Kysely<ProximityDatabase>,
    private readonly _readDb: Kysely<ProximityDatabase>,
  ) {}

  // Keep getters for internal infra usage; not part of domain port
  get db(): unknown {
    return this._db;
  }

  get readDb(): unknown {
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
