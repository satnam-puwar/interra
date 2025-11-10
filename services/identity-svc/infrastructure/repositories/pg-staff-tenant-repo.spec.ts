import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { CamelCasePlugin } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';

describe('PgStaffTenantRepo', () => {
  let db: Kysely<IdentityDatabase> | undefined;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  afterAll(async () => {
    if (pgContainer !== undefined) {
      await pgContainer.stop();
    }
  });

  afterEach(async () => {
    if (db !== undefined) {
      await db.destroy();
    }
  });

  beforeEach(async () => {
    if (!pgContainer) {
      throw new Error('pgContainer is not initialized');
    }
    await pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
  });

  it('placeholder test', () => {
    // TODO: Add proper test setup and test cases
    expect(true).toBe(true);
  });
});
