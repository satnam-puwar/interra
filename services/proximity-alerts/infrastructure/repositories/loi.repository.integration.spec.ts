import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgLocationOfInterestRepository } from './loi.repository';
import type { CreateLocationOfInterestPayload } from '@domain/interfaces';

let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
let db: Kysely<ProximityDatabase>;
let repo: PgLocationOfInterestRepository;

describe('PgLocationOfInterestRepository (integration)', () => {
  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
  }, 120_000);

  afterAll(async () => {
    await db?.destroy?.().catch(() => undefined);
    await snapshot?.pgContainer?.stop();
  }, 60_000);

  beforeEach(async () => {
    await snapshot.pgContainer.restoreSnapshot();
    db = new Kysely<ProximityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgLocationOfInterestRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('create() inserts geography via ST_GeogFromText and returns full row (returningAll)', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000aa');
    const wkt = 'POINT(-122.4194 37.7749)';

    const createPayload: CreateLocationOfInterestPayload = {
      userId,
      name: 'Home',
      description: undefined,
      location: wkt,
      radiusMeters: 1000,
      enabled: true,
    };

    const created = await repo.create(createPayload);

    expect(created.loiId).toBeInstanceOf(UUID);
    expect(created.userId.attributes.value).toBe(userId.attributes.value);
    expect(created.name).toBe('Home');
    expect(created.enabled).toBe(true);
    expect(created.description).toBeUndefined();
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);

    // Verify geography stored correctly using ST_AsText from the DB
    const row = (await db
      .selectFrom('proximity.locations_of_interest')
      .select([sql<string>`ST_AsText(location)`.as('wkt'), 'loiId'])
      .where('loiId', '=', created.loiId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;

    expect(row?.wkt).toBe('POINT(-122.4194 37.7749)');
  });

  it('update() sets new location via ST_GeogFromText and returns updated row (returningAll)', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000ab');
    const createPayload2: CreateLocationOfInterestPayload = {
      userId,
      name: 'Office',
      location: 'POINT(-73.9851 40.7589)',
      radiusMeters: 500,
      enabled: true,
    };

    const created = await repo.create(createPayload2);

    const prevUpdatedAt = created.updatedAt;

    const updated = await repo.update(created.loiId, {
      name: 'HQ',
      location: 'POINT(-73.9855 40.7592)',
      radiusMeters: 750,
    });

    expect(updated?.name).toBe('HQ');
    expect(updated?.radiusMeters).toBe(750);
    expect(updated?.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());

    const row = (await db
      .selectFrom('proximity.locations_of_interest')
      .select([sql<string>`ST_AsText(location)`.as('wkt')])
      .where('loiId', '=', created.loiId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;
    expect(row?.wkt).toBe('POINT(-73.9855 40.7592)');
  });

  it('getEnabledByUserId returns only enabled LOIs for the user', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000ac');
    await repo.create({
      userId,
      name: 'EnabledOne',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 1000,
      enabled: true,
    });
    await repo.create({
      userId,
      name: 'DisabledOne',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 1000,
      enabled: false,
    });

    const enabled = await repo.getEnabledByUserId(userId);
    expect(enabled.length).toBe(1);
    expect(enabled[0].name).toBe('EnabledOne');
  });

  it('findEnabledWithinDistanceOfPoint returns rows with computed distance', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000ad');
    const near = await repo.create({
      userId,
      name: 'Near',
      location: 'POINT(-73.9851 40.7589)', // Times Square
      radiusMeters: 500,
      enabled: true,
    });
    await repo.create({
      userId,
      name: 'Far',
      location: 'POINT(-0.1278 51.5074)', // London
      radiusMeters: 500,
      enabled: true,
    });

    const point = 'POINT(-73.9852 40.7590)';
    const results = await repo.findEnabledWithinDistanceOfPoint(point, 2000);
    const foundIds = results.map(r => r.loiId.attributes.value);
    expect(foundIds).toContain(near.loiId.attributes.value);
    // Ensure distance is a positive finite number
    const nearRes = results.find(r => r.loiId.attributes.value === near.loiId.attributes.value);
    expect(typeof nearRes?.distance).toBe('number');
    expect(Number.isFinite(nearRes!.distance)).toBe(true);
    expect(nearRes!.distance).toBeGreaterThanOrEqual(0);
  });

  it('update() sets and clears incidentCreationTimestamp with mapping to undefined when null', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000af');
    const created = await repo.create({
      userId,
      name: 'With TS',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 250,
      enabled: true,
    });

    const ts = new Date('2024-04-01T00:00:00.000Z');
    const withTs = await repo.update(created.loiId, { incidentCreationTimestamp: ts });
    expect(withTs?.incidentCreationTimestamp?.toISOString()).toBe('2024-04-01T00:00:00.000Z');

    const cleared = await repo.update(created.loiId, {
      incidentCreationTimestamp: null,
    });
    expect(cleared?.incidentCreationTimestamp).toBeUndefined();
  });

  it('delete() removes a row and returns true', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000ae');
    const created = await repo.create({
      userId,
      name: 'Temp',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 100,
      enabled: true,
    });

    const ok = await repo.delete(created.loiId);
    expect(ok).toBe(true);

    const fetched = await repo.getById(created.loiId);
    expect(fetched).toBeNull();
  });
});
