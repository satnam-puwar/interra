import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { CadDatabase } from '@infrastructure/database/database';
import { PgStateRepository } from './pg-state-repo';

describe('PgStateRepository', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let db: Kysely<CadDatabase>;
  let repo: PgStateRepository;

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
    repo = new PgStateRepository(db);
  });

  it('returns false when state does not exist and true after insert', async () => {
    const stateId = new UUID();

    // should not exist initially
    expect(await repo.stateExists(stateId)).toBe(false);

    // insert state lookup row
    await db
      .insertInto('lookup.states')
      .values({
        id: stateId.attributes.value,
        name: 'TestState',
        fipsState: '99',
        geom: null,
      })
      .execute();

    // now it should exist
    expect(await repo.stateExists(stateId)).toBe(true);
  });
});
