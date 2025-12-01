import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { NotificationDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<NotificationDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      await this.db.selectFrom('notification.notification_feed').selectAll().limit(1).execute();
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
