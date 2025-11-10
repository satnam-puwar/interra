import type { IDatabaseService } from '@domain/interfaces/database-service';
import type { CadDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      // Later this can be replaced with a lightweight query specific to the CAD service schema
      await this.db.connection().execute(async () => {
        return Promise.resolve(true);
      });
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    try {
      await this.db.destroy();
    } catch {
      // swallow errors on shutdown
    }
  }
}
