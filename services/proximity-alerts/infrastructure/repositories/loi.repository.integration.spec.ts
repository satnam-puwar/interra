import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Kysely, PostgresDialect, CamelCasePlugin, sql } from 'kysely';
import { Pool } from 'pg';
import type { ProximityDatabase } from '../../infrastructure/database/database.js';
import { PgLocationOfInterestRepository } from './loi.repository.js';
import { UUID } from '@intterra/shared-domain/value-objects';
let pg: StartedPostgreSqlContainer;
let db: Kysely<ProximityDatabase>;
let repo: PgLocationOfInterestRepository;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PROXIMITY_SCHEMA = 'proximity';

async function runMigrations(pgUrl: string) {
  const pgMod = await import('pg');
  const client = new pgMod.Client({ connectionString: pgUrl });
  await client.connect();
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${PROXIMITY_SCHEMA}`);
  const migrationsDir = path.resolve(__dirname, '../database/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    const sqlText = fs.readFileSync(path.join(migrationsDir, f), 'utf8');
    await client.query(sqlText);
  }
  await client.end();
}

describe('PgLocationOfInterestRepository (integration)', () => {
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgis/postgis:15-3.5-alpine')
      .withDatabase('proximity')
      .withUsername('local')
      .withPassword('local')
      .withStartupTimeout(60_000)
      .start();

    const pgUrl = pg.getConnectionUri();
    await runMigrations(pgUrl);

    db = new Kysely<ProximityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool({ connectionString: pgUrl }),
      }),
      plugins: [new CamelCasePlugin()],
    });

    repo = new PgLocationOfInterestRepository(db);
  }, 120_000);

  afterAll(async () => {
    await db?.destroy?.().catch(() => undefined);
    await pg?.stop();
  }, 60_000);

  afterEach(async () => {
    // Clean per test to avoid cross-test coupling
    await db
      .deleteFrom('proximity.reverse_geofence_index')
      .execute()
      .catch(() => undefined);
    await db
      .deleteFrom('proximity.incidents')
      .execute()
      .catch(() => undefined);
    await db
      .deleteFrom('proximity.locations_of_interest')
      .execute()
      .catch(() => undefined);
  });

  it('create() inserts geography via ST_GeogFromText and returns full row (returningAll)', async () => {
    const userId = new UUID('00000000-0000-4000-8000-0000000000aa');
    const wkt = 'POINT(-122.4194 37.7749)';

    const created = await repo.create({
      userId,
      name: 'Home',
      description: undefined,
      location: wkt,
      radiusMeters: 1000,
      enabled: true,
    } as any);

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
    const created = await repo.create({
      userId,
      name: 'Office',
      location: 'POINT(-73.9851 40.7589)',
      radiusMeters: 500,
      enabled: true,
    } as any);

    const prevUpdatedAt = created.updatedAt;

    const updated = await repo.update(created.loiId, {
      name: 'HQ',
      location: 'POINT(-73.9855 40.7592)',
      radiusMeters: 750,
    } as any);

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
    } as any);
    await repo.create({
      userId,
      name: 'DisabledOne',
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 1000,
      enabled: false,
    } as any);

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
    } as any);
    await repo.create({
      userId,
      name: 'Far',
      location: 'POINT(-0.1278 51.5074)', // London
      radiusMeters: 500,
      enabled: true,
    } as any);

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
    } as any);

    const ts = new Date('2024-04-01T00:00:00.000Z');
    const withTs = await repo.update(created.loiId, { incidentCreationTimestamp: ts } as any);
    expect(withTs?.incidentCreationTimestamp?.toISOString()).toBe('2024-04-01T00:00:00.000Z');

    const cleared = await repo.update(created.loiId, {
      incidentCreationTimestamp: undefined as unknown as Date,
    } as any);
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
    } as any);

    const ok = await repo.delete(created.loiId);
    expect(ok).toBe(true);

    const fetched = await repo.getById(created.loiId);
    expect(fetched).toBeNull();
  });
});
