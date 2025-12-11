import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  constructor(private readonly db: Kysely<AttachmentDatabase>) {}

  async isHealthy(): Promise<boolean> {
    try {
      await this.db.selectFrom('attachment.attachments').selectAll().limit(1).execute();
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
