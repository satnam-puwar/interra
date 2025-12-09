import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { NotificationDatabase } from '@infrastructure/database/database';
import { sql, type Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<NotificationDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      // Check if notification schema exists
      await sql`SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'notification'`.execute(
        this.db,
      );
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    try {
      await this.db.destroy();
    } catch (error) {
      // Log the error for debugging purposes
      console.error('Failed to close database connection:', error);
    }
  }
}
