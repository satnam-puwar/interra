import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';

describe('PgStaffTenantRepo', () => {
  let db: Kysely<IdentityDatabase> | undefined;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'] | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer, db } = snapshot);
  }, 60000);

  afterAll(async () => {
    if (pgContainer) {
      await pgContainer.stop();
    }
  });

  afterEach(async () => {
    if (db !== undefined) {
      await db.destroy();
    }
  });

  it('placeholder test', () => {
    // TODO: Add proper test setup and test cases
    expect(true).toBe(true);
  });
});
