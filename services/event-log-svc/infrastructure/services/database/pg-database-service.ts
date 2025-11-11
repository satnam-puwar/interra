import type { IDatabaseService } from '@domain/interfaces';
import type { EventLogDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      await this.db.selectFrom('event_log.event_logs').selectAll().limit(1).execute();
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    try {
      await this.db.destroy();
    } catch {
      // Handle error
    }
  }
}
