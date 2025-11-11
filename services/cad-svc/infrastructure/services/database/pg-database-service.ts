import type { IDatabaseService } from '@domain/interfaces/database-service';
import type { CadDatabase } from '@infrastructure/database/database';
import { sql, type Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      await sql`SELECT 1`.execute(this.db);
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
