import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { CadDatabase } from '@infrastructure/database/database';
import { PgStationRepository } from './pg-station-repo';
import { createMockStation, user1Id, tenant1Id } from '../../tests/fixtures';

describe('PgStationRepository (integration)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let db: Kysely<CadDatabase>;
  let repo: PgStationRepository;

  async function dumpDbState(label: string): Promise<void> {
    try {
      const stations = await db.selectFrom('cad_core.stations').selectAll().execute();

      console.log(label, 'STATIONS:', stations);
      const maps = await db.selectFrom('cad_core.stations_jurisdictions').selectAll().execute();

      console.log(label, 'STATION_JURISDICTIONS:', maps);
    } catch (err) {
      console.log('dumpDbState error', err);
    }
  }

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
    repo = new PgStationRepository(db);
  });

  it('inserts a station with a single jurisdiction and returns mapped Station', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictionLevel1Id: regionId,
      identifier: 'T-PG-1',
    } as any);
    // Ensure repository sees jurisdictions array (VOs)
    (station as any).attributes.jurisdictions = [regionId];

    // create minimal supporting rows
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'test',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Style1',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('cad_core.jurisdictions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region One',
        version: 1,
        status: true,
        jurisdictionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Test Agency',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station);

    expect(saved).toBeDefined();
    // verify station row was persisted
    const stationRow = await db
      .selectFrom('cad_core.stations')
      .selectAll()
      .where('id', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .executeTakeFirst();
    // dump DB state for debugging if station row missing
    if (!stationRow) await dumpDbState('inserts a station - after save');
    expect(stationRow).toBeDefined();
    expect(saved.attributes.tenantId.attributes.value).toBe(station.attributes.tenantId.attributes.value);
    expect(saved.attributes.identifier).toBe('T-PG-1');
    // mapping should be created
    const maps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .where('active', '=', true)
      .execute();
    expect(maps.length).toBe(1);
    expect(maps[0].jurisdictionId).toBe(regionId.attributes.value);
  });

  it('removes existing mappings and replaces with new set', async () => {
    const regionOld = new UUID();
    const regionNew = new UUID();
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictionLevel1Id: regionOld,
      identifier: 'T-PG-R',
    } as any);
    (station as any).attributes.jurisdictions = [regionOld];

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'r',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleR',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    for (const r of [regionOld, regionNew]) {
      await db
        .insertInto('cad_core.jurisdictions')
        .values({
          id: r.attributes.value,
          tenantId: seededTenant.attributes.value,
          value: `Region ${r.attributes.value.slice(0, 6)}`,
          version: 1,
          status: true,
          jurisdictionType: regionTypeId.attributes.value,
          geometryStyle: geometryStyleId.attributes.value,
          createdBy: user1Id.attributes.value,
          createdAt: station.createdAt,
          updatedBy: user1Id.attributes.value,
          updatedAt: station.updatedAt,
        })
        .execute();
    }

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency R',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // initial save with old region
    await repo.save(station);

    // update station to new region set
    const updated = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictionLevel1Id: regionNew,
      identifier: 'T-PG-R',
    } as any);
    // ensure jurisdictions present on updated station and preserve id
    (updated as any).attributes.jurisdictions = [regionNew];
    // keep same id
    (updated as any).id = station.id;

    const saved2 = await repo.save(updated);
    expect(saved2).toBeDefined();
    // dump DB state for debugging if mapping not present
    await dumpDbState('removes existing mappings - after save2');

    // old mapping should be soft-deactivated
    const allMaps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    const active = allMaps.filter(m => m.active);
    expect(active.length).toBe(1);
    expect(active[0].jurisdictionId).toBe(regionNew.attributes.value);
  });

  // Additional behavioral tests

  it('does not create mappings when station has no jurisdictions', async () => {
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [],
      identifier: 'T-PG-NO-J',
    } as any);

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency NoJ',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station);
    expect(saved).toBeDefined();

    const maps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    expect(maps.length).toBe(0);
  });

  it('avoids duplicating mappings when desired equals existing (same order)', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [regionId],
      identifier: 'T-PG-NODUP',
    } as any);
    // createMockStation doesn't forward `jurisdictions` in this repo's fixtures,
    // ensure the repository sees UUID value-objects on the domain entity
    (station as any).attributes.jurisdictions = [regionId];

    // create supporting rows
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'dup',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleDup',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('cad_core.jurisdictions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'DupRegion',
        version: 1,
        status: true,
        jurisdictionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency Dup',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // initial save
    await repo.save(station);
    // second save with same jurisdictions/order
    await repo.save(station);
    await dumpDbState('avoids duplicating mappings - after second save');

    const maps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    const active = maps.filter(m => m.active);
    expect(active.length).toBe(1);
    expect(active[0].jurisdictionId).toBe(regionId.attributes.value);
  });

  it('replaces mappings when only order changes (order-sensitive)', async () => {
    const regionA = new UUID();
    const regionB = new UUID();
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [regionA, regionB],
      identifier: 'T-PG-ORDER',
    } as any);
    (station as any).attributes.jurisdictions = [regionA, regionB];

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'order',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleOrder',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    for (const r of [regionA, regionB]) {
      await db
        .insertInto('cad_core.jurisdictions')
        .values({
          id: r.attributes.value,
          tenantId: seededTenant.attributes.value,
          value: `Region ${r.attributes.value.slice(0, 6)}`,
          version: 1,
          status: true,
          jurisdictionType: regionTypeId.attributes.value,
          geometryStyle: geometryStyleId.attributes.value,
          createdBy: user1Id.attributes.value,
          createdAt: station.createdAt,
          updatedBy: user1Id.attributes.value,
          updatedAt: station.updatedAt,
        })
        .execute();
    }

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency Order',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // initial save with [A, B]
    await repo.save(station);

    // update to [B, A]
    const updated = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [regionB, regionA],
      identifier: 'T-PG-ORDER',
    } as any);
    // keep same id
    (updated as any).id = station.id;
    (updated as any).attributes.jurisdictions = [regionB, regionA];

    await repo.save(updated);
    await dumpDbState('replaces mappings when order changes - after updated save');

    const maps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .orderBy('createdAt', 'asc')
      .execute();

    const active = maps.filter(m => m.active).map(m => m.jurisdictionId);
    expect(active).toEqual([regionB.attributes.value, regionA.attributes.value]);
  });

  it('persists geometry when coords provided and returns lat/lon', async () => {
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      latitude: 40.123,
      longitude: -75.456,
      identifier: 'T-PG-GEO',
    } as any);

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency Geo',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station);
    expect(saved).toBeDefined();
    // should roundtrip coords to returned domain entity
    expect(saved.attributes.latitude).toBeCloseTo(40.123, 6);
    expect(saved.attributes.longitude).toBeCloseTo(-75.456, 6);
  });

  it('removes mappings when updated to empty jurisdictions (soft-deactivate)', async () => {
    const regionOld = new UUID();
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [regionOld],
      identifier: 'T-PG-REMOVE',
    } as any);
    (station as any).attributes.jurisdictions = [regionOld];

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'r',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleR',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('cad_core.jurisdictions')
      .values({
        id: regionOld.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: `Region ${regionOld.attributes.value.slice(0, 6)}`,
        version: 1,
        status: true,
        jurisdictionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency R',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // initial save with mapping
    await repo.save(station);

    // update to no jurisdictions
    const updated = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [],
      identifier: 'T-PG-REMOVE',
    } as any);
    (updated as any).id = station.id;

    const saved2 = await repo.save(updated);
    expect(saved2).toBeDefined();

    const maps = await db
      .selectFrom('cad_core.stations_jurisdictions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    // all mappings should be soft-deleted (no active rows)
    const active = maps.filter(m => m.active);
    expect(active.length).toBe(0);
  });

  it('parses date-only fields correctly when provided', async () => {
    const agencyId = new UUID();
    const seededTenant = tenant1Id;

    const start = new Date('2020-01-01T00:00:00.000Z');
    const end = new Date('2021-01-01T00:00:00.000Z');

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      startDate: start,
      endDate: end,
      identifier: 'T-PG-DATE',
    } as any);

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency Date',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station);
    expect(saved.attributes.startDate?.toISOString()).toBe(start.toISOString());
    expect(saved.attributes.endDate?.toISOString()).toBe(end.toISOString());
  });

  it('inserts duplicate mappings when duplicate jurisdiction ids provided', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID();

    const station = createMockStation({
      tenantId: seededTenant,
      agencyId,
      jurisdictions: [regionId, regionId],
      identifier: 'T-PG-DUP',
    } as any);
    (station as any).attributes.jurisdictions = [regionId, regionId];

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.jurisdiction_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'dup2',
        active: true,
        jurisdictionTypeParent: null,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
        isDeleted: false,
      })
      .execute();

    await db
      .insertInto('cad_core.geometry_style')
      .values({
        id: geometryStyleId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'StyleDup2',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('cad_core.jurisdictions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'DupRegion2',
        version: 1,
        status: true,
        jurisdictionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency Dup2',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // Current repository attempts to insert each jurisdiction in order.
    // When duplicates are provided the DB unique index will reject the second insert.
    await expect(async () => await repo.save(station)).rejects.toThrow(
      /uq_stations_jurisdictions_station_jurisdiction/,
    );
  });
});
