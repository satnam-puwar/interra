import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { CadDatabase } from '@infrastructure/database/database';
import { PgJurisdictionRepository } from './pg-jurisdiction-repo';
import { user1Id } from '../../tests/fixtures';

describe('PgJurisdictionRepository', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let db: Kysely<CadDatabase>;
  let repo: PgJurisdictionRepository;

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
    repo = new PgJurisdictionRepository(db);
  });

  it('returns false when jurisdiction does not exist and true after insert (tenant-scoped)', async () => {
    const jurisdictionId = new UUID();
    const seededTenant = new UUID();

    // should not exist initially
    expect(await repo.jurisdictionExists(jurisdictionId, seededTenant)).toBe(false);

    // create required lookup rows: jurisdiction_type and geometry_style
    const jurisdictionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: jurisdictionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'TEST_TYPE',
        description: 'test',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleJ',
        description: 'desc',
        styleJson: { type: 'polygon' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
      })
      .execute();

    // insert jurisdiction row
    await db
      .insertInto('cad_core.jurisdictions')
      .values({
        id: jurisdictionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'J-1',
        description: null,
        version: 1,
        status: true,
        jurisdictionType: jurisdictionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        geom: null,
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
      })
      .execute();

    // now it should exist for the same tenant
    expect(await repo.jurisdictionExists(jurisdictionId, seededTenant)).toBe(true);

    // and a different tenant should still be false
    const otherTenant = new UUID();
    expect(await repo.jurisdictionExists(jurisdictionId, otherTenant)).toBe(false);
  });
});
