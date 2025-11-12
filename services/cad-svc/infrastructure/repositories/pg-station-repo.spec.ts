import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { CadDatabase } from '@infrastructure/database/database';
import { PgStationRepository } from './pg-station-repo';
import { createMockStation, tenant1Id, user1Id } from '../../../../services/cad-svc/tests/fixtures';
import { Station } from '@domain/entities/station.entity';

describe('PgStationRepository', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let db: Kysely<CadDatabase>;
  let repo: PgStationRepository;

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

  it('inserts a station with geom and station->region mapping', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    // create a mock station entity that references the agency and region
    const station = createMockStation({
      agencyId: agencyId,
      jurisdictionLevel1Id: regionId,
      latitude: 34.05,
      longitude: -118.25,
      identifier: 'T-PG-1',
    });

    // insert required lookup rows: agency, region_type and geometry_style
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
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'Test',
        active: true,
        regionTypeParent: null,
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
        tenantId: tenant1Id.attributes.value,
        name: 'Test Style',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: tenant1Id.attributes.value,
        value: 'Test Region',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station, seededTenant, [regionId]);

    expect(saved).toBeDefined();
    expect(saved.attributes.latitude).toBeCloseTo(34.05, 6);
    expect(saved.attributes.longitude).toBeCloseTo(-118.25, 6);

    // verify mapping exists in DB
    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    expect(maps.length).toBeGreaterThanOrEqual(1);
    const active = maps.filter(m => m.active);
    expect(active.length).toBe(1);
    expect(active[0].regionId).toBe(regionId.attributes.value);
  });

  it('agency/region/state existence helpers work as expected', async () => {
    const agencyId = new UUID();
    const regionId = new UUID();
    const stateId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    // initially none exist
    expect(await repo.agencyExists(agencyId, seededTenant)).toBe(false);
    expect(await repo.regionExists(regionId, seededTenant)).toBe(false);
    expect(await repo.stateExists(stateId)).toBe(false);

    // insert agency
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

    // insert region_type/geometry_style and region
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'desc',
        active: true,
        regionTypeParent: null,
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
        name: 'Style',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
      })
      .execute();

    await db
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'R1',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: new Date(),
        updatedBy: user1Id.attributes.value,
        updatedAt: new Date(),
      })
      .execute();

    // insert state lookup
    await db
      .insertInto('lookup.states')
      .values({ id: stateId.attributes.value, name: 'CA', fipsState: '06', geom: null })
      .execute();

    expect(await repo.agencyExists(agencyId, seededTenant)).toBe(true);
    expect(await repo.regionExists(regionId, seededTenant)).toBe(true);
    expect(await repo.stateExists(stateId)).toBe(true);
  });

  it('replaces existing region mapping on update (soft-deletes old mapping)', async () => {
    const regionA = new UUID();
    const regionB = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({
      agencyId,
      jurisdictionLevel1Id: regionA,
      identifier: 'T-PG-2',
    });

    // insert agency and both regions
    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Test Agency 2',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const regionTypeId2 = new UUID();
    const geometryStyleId2 = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId2.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'DISTRICT',
        description: 'Test district',
        active: true,
        regionTypeParent: null,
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
        id: geometryStyleId2.attributes.value,
        tenantId: tenant1Id.attributes.value,
        name: 'District Style',
        description: 'desc',
        styleJson: { type: 'polygon' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    for (const r of [regionA, regionB]) {
      await db
        .insertInto('cad_core.regions')
        .values({
          id: r.attributes.value,
          tenantId: tenant1Id.attributes.value,
          value: `Region ${r.attributes.value.slice(0, 6)}`,
          version: 1,
          status: true,
          regionType: regionTypeId2.attributes.value,
          geometryStyle: geometryStyleId2.attributes.value,
          createdBy: user1Id.attributes.value,
          createdAt: station.createdAt,
          updatedBy: user1Id.attributes.value,
          updatedAt: station.updatedAt,
        })
        .execute();
    }

    // first save (insert)
    await repo.save(station, seededTenant, [regionA]);

    // update station to use regionB by creating a new Station instance with same id
    const metadata = {
      id: station.id,
      createdAt: station.createdAt,
      createdBy: station.createdBy,
      updatedAt: new Date(),
      updatedBy: user1Id,
    } as const;

    const updated = Station.create(
      {
        tenantId: new UUID(station.attributes.tenantId.attributes.value),
        title: station.attributes.title,
        description: station.attributes.description ?? null,
        identifier: station.attributes.identifier ?? null,
        agencyId: station.attributes.agencyId,
        jurisdictionLevel1Id: regionB,
        jurisdictionLevel2Id: station.attributes.jurisdictionLevel2Id ?? null,
        jurisdictionLevel3Id: station.attributes.jurisdictionLevel3Id ?? null,
        jurisdictionLevel4Id: station.attributes.jurisdictionLevel4Id ?? null,
        address1: station.attributes.address1 ?? null,
        address2: station.attributes.address2 ?? null,
        city: station.attributes.city ?? null,
        state: station.attributes.state ?? null,
        postalCode: station.attributes.postalCode ?? null,
        country: station.attributes.country ?? null,
        latitude: station.attributes.latitude ?? null,
        longitude: station.attributes.longitude ?? null,
        startDate: station.attributes.startDate ?? null,
        endDate: station.attributes.endDate ?? null,
        staffingLevel: station.attributes.staffingLevel ?? null,
        version: station.attributes.version,
        active: station.attributes.active,
        status: station.attributes.status,
      },
      metadata,
    );

    await repo.save(updated, seededTenant, [regionB]);

    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .orderBy('createdAt', 'asc')
      .execute();

    // old mapping should be deactivated and new one active
    const active = maps.filter(m => m.active);
    const inactive = maps.filter(m => !m.active);
    expect(active.length).toBe(1);
    expect(active[0].regionId).toBe(regionB.attributes.value);
    expect(inactive.length).toBeGreaterThanOrEqual(1);
  });

  it('updates an existing station (update path) and does not duplicate mappings when unchanged', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({ agencyId, jurisdictionLevel1Id: regionId, identifier: 'T-PG-U' });

    // ensure supporting rows
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'Test',
        active: true,
        regionTypeParent: null,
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
        name: 'StyleU',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Update Region',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
        geometryStyle: geometryStyleId.attributes.value,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // insert agency and initial station row (simulate existing record)
    await db
      .insertInto('core.agencies')
      .values({
        id: agencyId.attributes.value,
        tenantId: seededTenant.attributes.value,
        name: 'Agency U',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await db
      .insertInto('cad_core.stations')
      .values({
        id: station.id.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'Old Title',
        description: station.attributes.description,
        identifier: station.attributes.identifier,
        version: 1,
        active: true,
        status: 'Operational',
        startDate: null,
        endDate: null,
        agencyId: agencyId.attributes.value,
        address1: null,
        address2: null,
        city: null,
        state: null,
        postalCode: null,
        country: null,
        geom: null,
        createdBy: user1Id.attributes.value,
        updatedBy: user1Id.attributes.value,
      })
      .execute();

    // existing mapping
    await db
      .insertInto('cad_core.stations_regions')
      .values({
        id: new UUID().attributes.value,
        tenantId: seededTenant.attributes.value,
        version: 1,
        active: true,
        stationId: station.id.attributes.value,
        regionId: regionId.attributes.value,
        createdBy: user1Id.attributes.value,
        updatedBy: user1Id.attributes.value,
      })
      .execute();

    // call save which should take update path and not duplicate mapping
    const saved = await repo.save(station, seededTenant, [regionId]);

    expect(saved).toBeDefined();
    // version should have incremented (update used version + 1)
    expect(saved.attributes.version).toBeGreaterThanOrEqual(2);

    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();

    // still only one active mapping for the same region
    const active = maps.filter(m => m.active);
    expect(active.length).toBe(1);
    expect(active[0].regionId).toBe(regionId.attributes.value);
  });

  it('removes existing mappings when desired regions are empty (soft-deletes)', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({ agencyId, jurisdictionLevel1Id: regionId, identifier: 'T-PG-R' });

    // create supporting rows and station
    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'DISTRICT',
        description: 'd',
        active: true,
        regionTypeParent: null,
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region R',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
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

    await db
      .insertInto('cad_core.stations')
      .values({
        id: station.id.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: station.attributes.title,
        description: station.attributes.description,
        identifier: station.attributes.identifier,
        version: 1,
        active: true,
        status: 'Operational',
        startDate: null,
        endDate: null,
        agencyId: agencyId.attributes.value,
        address1: null,
        address2: null,
        city: null,
        state: null,
        postalCode: null,
        country: null,
        geom: null,
        createdBy: user1Id.attributes.value,
        updatedBy: user1Id.attributes.value,
      })
      .execute();

    // add an active mapping
    await db
      .insertInto('cad_core.stations_regions')
      .values({
        id: new UUID().attributes.value,
        tenantId: seededTenant.attributes.value,
        version: 1,
        active: true,
        stationId: station.id.attributes.value,
        regionId: regionId.attributes.value,
        createdBy: user1Id.attributes.value,
        updatedBy: user1Id.attributes.value,
      })
      .execute();

    // call save with empty desired regions
    const saved = await repo.save(station, seededTenant, []);
    expect(saved).toBeDefined();

    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();
    const active = maps.filter(m => m.active);
    const inactive = maps.filter(m => !m.active);

    expect(active.length).toBe(0);
    expect(inactive.length).toBeGreaterThanOrEqual(1);
  });

  it('returns null lat/long when no geom present', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({ agencyId, jurisdictionLevel1Id: regionId, latitude: null, longitude: null });

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'd',
        active: true,
        regionTypeParent: null,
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
        name: 'StyleG',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region G',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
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
        name: 'Agency G',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station, seededTenant, [regionId]);
    expect(saved.attributes.latitude).toBeNull();
    expect(saved.attributes.longitude).toBeNull();
  });

  it('inserts multiple region mappings and preserves insertion order', async () => {
    const regionIds = [new UUID(), new UUID(), new UUID()];
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({ agencyId, jurisdictionLevel1Id: regionIds[0], latitude: 10, longitude: 20 });

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'multi',
        active: true,
        regionTypeParent: null,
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
        name: 'MultiStyle',
        description: 'desc',
        styleJson: { type: 'point' },
        version: 1,
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    for (const r of regionIds) {
      await db
        .insertInto('cad_core.regions')
        .values({
          id: r.attributes.value,
          tenantId: seededTenant.attributes.value,
          value: `Region ${r.attributes.value.slice(0, 6)}`,
          version: 1,
          status: true,
          regionType: regionTypeId.attributes.value,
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
        name: 'Agency M',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station, seededTenant, regionIds);
    expect(saved).toBeDefined();

    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .orderBy('createdAt', 'asc')
      .execute();
    const active = maps.filter(m => m.active).map(m => m.regionId);
    expect(active).toHaveLength(regionIds.length);
    // ensure insertion order preserved
    expect(active).toEqual(regionIds.map(r => r.attributes.value));
  });

  it('persists and maps startDate and endDate correctly', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({
      agencyId,
      jurisdictionLevel1Id: regionId,
      startDate: new Date('2022-02-02'),
      endDate: new Date('2023-03-03'),
    });

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'dates',
        active: true,
        regionTypeParent: null,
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
        name: 'StyleD',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region D',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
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
        name: 'Agency D',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    const saved = await repo.save(station, seededTenant, [regionId]);
    expect(saved.attributes.startDate).toBeInstanceOf(Date);
    expect(saved.attributes.endDate).toBeInstanceOf(Date);
    // Normalize to ISO date (YYYY-MM-DD) and compare to the original input to avoid TZ issues
    const inputSd = (station.attributes.startDate as Date).toISOString().slice(0, 10);
    const inputEd = (station.attributes.endDate as Date).toISOString().slice(0, 10);
    const savedSd = (saved.attributes.startDate as Date).toISOString().slice(0, 10);
    const savedEd = (saved.attributes.endDate as Date).toISOString().slice(0, 10);
    expect(savedSd).toBe(inputSd);
    expect(savedEd).toBe(inputEd);
  });

  it('handles state and country population on save and map back to UUIDs', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const stateId = new UUID();
    const countryId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({
      agencyId,
      jurisdictionLevel1Id: regionId,
      state: stateId,
      country: countryId,
    });

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'sc',
        active: true,
        regionTypeParent: null,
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
        name: 'StyleSC',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region SC',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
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
        name: 'Agency SC',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    // also create lookup state and country entries
    await db
      .insertInto('lookup.states')
      .values({ id: stateId.attributes.value, name: 'S', fipsState: '00', geom: null })
      .execute();
    await db
      .insertInto('lookup.states')
      .values({ id: countryId.attributes.value, name: 'C', fipsState: '99', geom: null })
      .execute();

    const saved = await repo.save(station, seededTenant, [regionId]);
    expect(saved.attributes.state?.attributes.value).toBe(stateId.attributes.value);
    expect(saved.attributes.country?.attributes.value).toBe(countryId.attributes.value);
  });

  it('filters out null and empty region ids from desired list', async () => {
    const regionId = new UUID();
    const agencyId = new UUID();
    const seededTenant = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');

    const station = createMockStation({ agencyId, jurisdictionLevel1Id: regionId });

    const regionTypeId = new UUID();
    const geometryStyleId = new UUID();

    await db
      .insertInto('cad_core.region_type')
      .values({
        id: regionTypeId.attributes.value,
        tenantId: seededTenant.attributes.value,
        title: 'JURISDICTION',
        description: 'filt',
        active: true,
        regionTypeParent: null,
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
        name: 'StyleF',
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
      .insertInto('cad_core.regions')
      .values({
        id: regionId.attributes.value,
        tenantId: seededTenant.attributes.value,
        value: 'Region F',
        version: 1,
        status: true,
        regionType: regionTypeId.attributes.value,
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
        name: 'Agency F',
        createdBy: user1Id.attributes.value,
        createdAt: station.createdAt,
        updatedBy: user1Id.attributes.value,
        updatedAt: station.updatedAt,
      })
      .execute();

    await repo.save(station, seededTenant, [regionId, null as any, '' as any]);
    const maps = await db
      .selectFrom('cad_core.stations_regions')
      .selectAll()
      .where('stationId', '=', station.id.attributes.value)
      .where('tenantId', '=', seededTenant.attributes.value)
      .execute();
    const active = maps.filter(m => m.active);
    expect(active.length).toBe(1);
    expect(active[0].regionId).toBe(regionId.attributes.value);
  });
});
