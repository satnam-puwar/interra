import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgLocationOfInterestRepository } from './location-of-interest.repo.pg';
import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { CamelCasePlugin, Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces/location-of-interest-service';

describe('PgLocationOfInterestRepository (integration)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let db: Kysely<ProximityDatabase>;
  let repo: PgLocationOfInterestRepository;
  const actorId = new UUID('ffffffff-ffff-4fff-8fff-ffffffffffff'); // Test actor ID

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
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1');
    const wkt = 'POINT(-122.4194 37.7749)';

    const created = await repo.create(
      {
        userId,
        name: 'Home',
        description: 'desc',
        location: wkt,
        radiusMeters: 1000,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );

    expect(created.loiId).toBeInstanceOf(UUID);
    expect(created.userId.attributes.value).toBe(userId.attributes.value);
    expect(created.name).toBe('Home');
    expect(created.enabled).toBe(true);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);

    const row = (await db
      .selectFrom('proximity.locations_of_interest')
      .select([sql<string>`ST_AsText(location)`.as('wkt')])
      .where('loiId', '=', created.loiId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;
    expect(row?.wkt).toBe(wkt);
  });

  it('getById returns null when not found', async () => {
    const res = await repo.getById(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'));
    expect(res).toBeNull();
  });

  it('getByUserId returns LOIs ordered by createdAt desc', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2');
    const first = await repo.create(
      {
        userId,
        name: 'Older',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );
    const second = await repo.create(
      {
        userId,
        name: 'Newer',
        location: 'POINT(1 1)',
        radiusMeters: 200,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );

    const baseTime = new Date('2025-01-01T00:00:00.000Z');
    await db
      .updateTable('proximity.locations_of_interest')
      .set({ createdAt: baseTime })
      .where('loiId', '=', first.loiId.attributes.value as string)
      .execute();
    await db
      .updateTable('proximity.locations_of_interest')
      .set({ createdAt: new Date(baseTime.getTime() + 1) })
      .where('loiId', '=', second.loiId.attributes.value as string)
      .execute();

    const res = await repo.getByUserId(userId);
    expect(res).toHaveLength(2);
    expect(res[0].loiId.attributes.value).toBe(second.loiId.attributes.value);
    expect(res[1].loiId.attributes.value).toBe(first.loiId.attributes.value);
  });

  it('getEnabledByUserId returns only enabled LOIs', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3');
    await repo.create(
      {
        userId,
        name: 'Enabled',
        location: 'POINT(2 2)',
        radiusMeters: 50,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );
    await repo.create(
      {
        userId,
        name: 'Disabled',
        location: 'POINT(3 3)',
        radiusMeters: 50,
        enabled: false,
      } as CreateLocationOfInterestPayload,
      actorId,
    );

    const res = await repo.getEnabledByUserId(userId);
    expect(res).toHaveLength(1);
    expect(res[0].enabled).toBe(true);
  });

  it('update() updates fields, can clear nullable ones via null, and can clear incidentCreationTimestamp via undefined', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4');
    const created = await repo.create(
      {
        userId,
        name: 'Mutable',
        description: 'd',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );

    const ts = new Date('2024-04-01T00:00:00.000Z');
    const updated = await repo.update(
      created.loiId,
      {
        name: 'Updated',
        radiusMeters: 20,
        enabled: false,
        description: null,
        incidentCreationTimestamp: ts,
        location: 'POINT(0.5 0.5)',
      } as UpdateLocationOfInterestPayload,
      actorId,
    );

    expect(updated?.name).toBe('Updated');
    expect(updated?.radiusMeters).toBe(20);
    expect(updated?.enabled).toBe(false);
    expect(updated?.description).toBeUndefined();
    expect(updated?.incidentCreationTimestamp?.toISOString()).toBe('2024-04-01T00:00:00.000Z');

    const row = (await db
      .selectFrom('proximity.locations_of_interest')
      .select([sql<string>`ST_AsText(location)`.as('wkt')])
      .where('loiId', '=', created.loiId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;
    expect(row?.wkt).toBe('POINT(0.5 0.5)');

    const cleared = await repo.update(
      created.loiId,
      {
        incidentCreationTimestamp: undefined,
      } as unknown as UpdateLocationOfInterestPayload,
      actorId,
    );
    expect(cleared?.incidentCreationTimestamp).toBeUndefined();
  });

  it('delete() removes a row and returns true, and false when no row', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5');
    const created = await repo.create(
      {
        userId,
        name: 'Delete',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );
    await expect(repo.delete(created.loiId)).resolves.toBe(true);
    await expect(repo.delete(created.loiId)).resolves.toBe(false);
  });

  it('create rejects when location is missing (DB enforces NOT NULL)', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6');
    await expect(
      repo.create(
        {
          userId,
          name: 'NoLoc',
          radiusMeters: 500,
          enabled: true,
        } as CreateLocationOfInterestPayload,
        actorId,
      ),
    ).rejects.toThrow();
  });

  it('update treats location: null as a no-op (does not update location)', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb7');
    const created = await repo.create(
      {
        userId,
        name: 'HasLoc',
        location: 'POINT(9 9)',
        radiusMeters: 100,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );
    const updated = await repo.update(created.loiId, { location: null } as UpdateLocationOfInterestPayload, actorId);
    // Location should remain unchanged (null is a no-op)
    expect(updated).not.toBeNull();
    expect(updated!.attributes.location).toBe(created.attributes.location);
  });

  it('findEnabledWithinDistanceOfPoint returns LOIs within max distance with computed distance', async () => {
    const userId = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb8');
    const near = await repo.create(
      {
        userId,
        name: 'Near',
        location: 'POINT(-73.9851 40.7589)',
        radiusMeters: 900,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );
    const far = await repo.create(
      {
        userId,
        name: 'Far',
        location: 'POINT(-0.1278 51.5074)',
        radiusMeters: 900,
        enabled: true,
      } as CreateLocationOfInterestPayload,
      actorId,
    );

    const results = await repo.findEnabledWithinDistanceOfPoint('POINT(-73.9852 40.7590)', 2000);
    const ids = results.map(r => r.loiId.attributes.value);
    expect(ids).toContain(near.loiId.attributes.value);
    expect(ids).not.toContain(far.loiId.attributes.value);
    expect(results).toHaveLength(1);
    const first = results.find(r => r.loiId.attributes.value === near.loiId.attributes.value);
    expect(typeof first?.distanceMeters).toBe('number');
  });
});
