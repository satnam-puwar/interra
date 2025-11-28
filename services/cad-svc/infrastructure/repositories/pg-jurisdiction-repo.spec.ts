import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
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

  describe('PgJurisdictionRepository.getJurisdictionByIds', () => {
    it('maps rows to UUID ids and parentIds (including null parent)', async () => {
      const id1 = new UUID();
      const id2 = new UUID();
      const parent1 = new UUID();
      const tenantId = new UUID();
      const jurisdictionType1 = new UUID();
      const jurisdictionType2 = new UUID();
      const geometryStyle1 = new UUID();
      const geometryStyle2 = new UUID();
      const createdBy = user1Id; // reuse fixture user id
      const updatedBy = user1Id;
      const createdAt = new Date('2024-01-01T00:00:00Z');
      const updatedAt = new Date('2024-01-02T00:00:00Z');

      const rows = [
        {
          jurisdictionId: id1.attributes.value,
          jurisdictionTypeParent: parent1.attributes.value,
          tenantId: tenantId.attributes.value,
          value: 'J-ROW-1',
          description: 'desc-1',
          version: 1,
          status: true,
          jurisdictionType: jurisdictionType1.attributes.value,
          geometryStyle: geometryStyle1.attributes.value,
          geom: null,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
          createdAt,
          updatedAt,
          isDeleted: false,
        },
        {
          jurisdictionId: id2.attributes.value,
          jurisdictionTypeParent: null,
          tenantId: tenantId.attributes.value,
          value: 'J-ROW-2',
          description: null,
          version: 2,
          status: false,
          jurisdictionType: jurisdictionType2.attributes.value,
          geometryStyle: geometryStyle2.attributes.value,
          geom: null,
          createdBy: createdBy.attributes.value,
          updatedBy: updatedBy.attributes.value,
          createdAt,
          updatedAt,
          isDeleted: false,
        },
      ];

      const execute = vi.fn().mockResolvedValue(rows);
      const whereSecond = vi.fn().mockReturnValue({ execute });
      const whereFirst = vi.fn().mockReturnValue({ where: whereSecond });
      const select = vi.fn().mockReturnValue({ where: whereFirst });
      const innerJoin = vi.fn().mockReturnValue({ select });
      const selectFrom = vi.fn().mockReturnValue({ innerJoin });

      const db: any = { selectFrom };
      const repo = new PgJurisdictionRepository(db);

      const ids = [id1, id2];
      const tenant = new UUID();

      const result = await repo.getJurisdictionByIds(ids, tenant);

      // ensure the DB query chain was invoked with expected table and join
      expect(selectFrom).toHaveBeenCalledWith('cad_core.jurisdictions as j');
      expect(innerJoin).toHaveBeenCalledWith('cad_core.jurisdiction_type as jt', 'j.jurisdictionType', 'jt.id');
      expect(select).toHaveBeenCalled();

      expect(result).toHaveLength(2);
      expect(result[0].id.attributes.value).toBe(id1.attributes.value);
      expect(result[0].attributes.parentId).not.toBeNull();
      expect(result[0].attributes.parentId!.attributes.value).toBe(parent1.attributes.value);

      expect(result[1].id.attributes.value).toBe(id2.attributes.value);
      expect(result[1].attributes.parentId).toBeNull();
    });

    it('returns empty array when no rows found', async () => {
      const execute = vi.fn().mockResolvedValue([]);
      const whereSecond = vi.fn().mockReturnValue({ execute });
      const whereFirst = vi.fn().mockReturnValue({ where: whereSecond });
      const select = vi.fn().mockReturnValue({ where: whereFirst });
      const innerJoin = vi.fn().mockReturnValue({ select });
      const selectFrom = vi.fn().mockReturnValue({ innerJoin });

      const db: any = { selectFrom };
      const repo = new PgJurisdictionRepository(db);

      const ids = [new UUID(), new UUID()];
      const tenant = new UUID();

      const result = await repo.getJurisdictionByIds(ids, tenant);
      expect(result).toEqual([]);
    });
  });
});
