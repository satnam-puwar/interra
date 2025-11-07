import type { IDatabaseService } from '@domain/interfaces/database-service';
// import type { Cad } from '@infrastructure/database/database';
// import type { Kysely } from 'kysely';

export class PgDatabaseService implements IDatabaseService {
  //   constructor(private readonly db: Kysely<CadDatabase>) {}
  constructor(private readonly db: true) {}

  async isHealthy(): Promise<boolean> {
    return await Promise.resolve(this.db);
  }

  async close(): Promise<void> {
    await Promise.resolve(this.db);
  }
}
