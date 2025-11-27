import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { CadDatabase } from '@infrastructure/database/database';
import { PgAgencyRepository } from './pg-agency-repo';
import { user1Id } from '../../tests/fixtures';

describe('PgAgencyRepository', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let db: Kysely<CadDatabase>;
  let repo: PgAgencyRepository;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 180000);

  afterAll(async () => {
    if (typeof pgContainer !== 'undefined') await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<CadDatabase>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgAgencyRepository(db);
  });

  it('returns false when agency does not exist and true after insert (tenant-scoped)', async () => {
    const agencyId = new UUID();
    const seededTenant = new UUID();

    // should not exist initially
    expect(await repo.agencyExists(agencyId, seededTenant)).toBe(false);

    // insert agency under seededTenant
    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Exist Agency',
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
      })
      .execute();

    // now it should exist for the same tenant
    expect(await repo.agencyExists(agencyId, seededTenant)).toBe(true);

    // and a different tenant should still be false
    const otherTenant = new UUID();
    expect(await repo.agencyExists(agencyId, otherTenant)).toBe(false);
  });
});
