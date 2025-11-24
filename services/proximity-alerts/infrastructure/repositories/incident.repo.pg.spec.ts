import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgIncidentRepository } from './incident.repo.pg';
import type { UpdateIncidentPayload } from '@domain/interfaces/incident-service';
import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { CamelCasePlugin, Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PgIncidentRepository (integration)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let db: Kysely<ProximityDatabase>;
  let repo: PgIncidentRepository;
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
    repo = new PgIncidentRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('create() inserts geography via ST_GeogFromText and returns full row (returningAll)', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a1');
    const wkt = 'POINT(-122.4194 37.7749)';

    const created = await repo.create(
      {
        tenantId,
        name: 'Incident Alpha',
        description: 'desc',
        location: wkt,
        radiusMeters: 1500,
        status: 'active',
        metadata: { a: 1 },
      },
      actorId,
    );

    expect(created.incidentId).toBeInstanceOf(UUID);
    expect(created.tenantId.attributes.value).toBe(tenantId.attributes.value);
    expect(created.name).toBe('Incident Alpha');
    expect(created.status).toBe('active');
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);

    const row = (await db
      .selectFrom('proximity.incidents')
      .select([sql<string>`ST_AsText(location)`.as('wkt')])
      .where('incidentId', '=', created.incidentId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;

    expect(row?.wkt).toBe(wkt);
  });

  it('getById returns null when not found', async () => {
    const res = await repo.getById(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'));
    expect(res).toBeNull();
  });

  it('getByTenantId returns incidents ordered by createdAt desc', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a2');
    const first = await repo.create(
      {
        tenantId,
        name: 'Older',
        location: 'POINT(0 0)',
        radiusMeters: 100,
        status: 'active',
      },
      actorId,
    );
    const second = await repo.create(
      {
        tenantId,
        name: 'Newer',
        location: 'POINT(1 1)',
        radiusMeters: 200,
        status: 'active',
      },
      actorId,
    );

    const baseTime = new Date('2025-01-01T00:00:00.000Z');
    await db
      .updateTable('proximity.incidents')
      .set({ createdAt: baseTime })
      .where('incidentId', '=', first.incidentId.attributes.value as string)
      .execute();
    await db
      .updateTable('proximity.incidents')
      .set({ createdAt: new Date(baseTime.getTime() + 1) })
      .where('incidentId', '=', second.incidentId.attributes.value as string)
      .execute();

    const res = await repo.getByTenantId(tenantId);
    expect(res).toHaveLength(2);
    expect(res[0].incidentId.attributes.value).toBe(second.incidentId.attributes.value);
    expect(res[1].incidentId.attributes.value).toBe(first.incidentId.attributes.value);
  });

  it('getActiveByTenantId returns only active incidents', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a3');
    await repo.create(
      {
        tenantId,
        name: 'Active',
        location: 'POINT(2 2)',
        radiusMeters: 50,
        status: 'active',
      },
      actorId,
    );
    await repo.create(
      {
        tenantId,
        name: 'Inactive',
        location: 'POINT(3 3)',
        radiusMeters: 50,
        status: 'inactive',
      },
      actorId,
    );

    const res = await repo.getActiveByTenantId(tenantId);
    expect(res).toHaveLength(1);
    expect(res[0].status).toBe('active');
  });

  it('update() updates fields and can clear nullable ones via null', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a4');
    const created = await repo.create(
      {
        tenantId,
        name: 'Mutable',
        description: 'd',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        status: 'active',
        metadata: { x: 1 },
      },
      actorId,
    );

    const ts = new Date('2025-01-01T00:00:00.000Z');
    const updated = await repo.update(
      created.incidentId,
      {
        name: 'Updated',
        radiusMeters: 20,
        status: 'inactive',
        description: null,
        metadata: null,
        endedAt: null,
        incidentCreationTimestamp: ts,
        location: 'POINT(0.5 0.5)',
      } as UpdateIncidentPayload,
      actorId,
    );

    expect(updated?.name).toBe('Updated');
    expect(updated?.radiusMeters).toBe(20);
    expect(updated?.status).toBe('inactive');
    expect(updated?.description).toBeUndefined();
    expect(updated?.metadata).toBeUndefined();
    expect(updated?.endedAt).toBeUndefined();
    expect(updated?.incidentCreationTimestamp?.toISOString()).toBe('2025-01-01T00:00:00.000Z');

    const row = (await db
      .selectFrom('proximity.incidents')
      .select([sql<string>`ST_AsText(location)`.as('wkt')])
      .where('incidentId', '=', created.incidentId.attributes.value as string)
      .executeTakeFirst()) as unknown as { wkt: string } | undefined;
    expect(row?.wkt).toBe('POINT(0.5 0.5)');
  });

  it('findActiveWithinPerimeter returns rows with distance and timestamp', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a5');
    const i1 = await repo.create(
      {
        tenantId,
        name: 'Near',
        location: 'POINT(-73.9851 40.7589)',
        radiusMeters: 500,
        status: 'active',
      },
      actorId,
    );
    await repo.create(
      {
        tenantId,
        name: 'Far',
        location: 'POINT(-0.1278 51.5074)',
        radiusMeters: 500,
        status: 'active',
      },
      actorId,
    );

    const point = 'POINT(-73.9852 40.7590)';
    const results = await repo.findActiveWithinPerimeter(point, 2000);
    const ids = results.map(r => r.incidentId.attributes.value);
    expect(ids).toContain(i1.incidentId.attributes.value);
    const first = results.find(r => r.incidentId.attributes.value === i1.incidentId.attributes.value);
    expect(typeof first?.distanceMeters).toBe('number');
    expect(first?.incidentCreationTimestamp instanceof Date).toBe(true);
  });

  it('findRecentActiveWithinPerimeter filters by since timestamp', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a6');
    const created = await repo.create(
      {
        tenantId,
        name: 'Recent',
        location: 'POINT(0 0)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );
    const since = new Date(Date.now() - 60_000);
    const results = await repo.findRecentActiveWithinPerimeter('POINT(0 0)', 10_000, since);
    expect(results.find(r => r.incidentId.attributes.value === created.incidentId.attributes.value)).toBeTruthy();
  });

  it('delete() removes a row and returns true, and false when no row', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a7');
    const created = await repo.create(
      {
        tenantId,
        name: 'To Delete',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        status: 'active',
      },
      actorId,
    );

    await expect(repo.delete(created.incidentId)).resolves.toBe(true);
    await expect(repo.delete(created.incidentId)).resolves.toBe(false);
  });

  it('handles different numDeletedRows types in delete operation', async () => {
    const tenantId = new UUID('00000000-0000-4000-8000-0000000000a8');
    const created = await repo.create(
      {
        tenantId,
        name: 'To Delete',
        location: 'POINT(0 0)',
        radiusMeters: 10,
        status: 'active',
      },
      actorId,
    );

    const deleted = await repo.delete(created.incidentId);
    expect(deleted).toBe(true);

    const notDeleted = await repo.delete(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab9'));
    expect(notDeleted).toBe(false);
  });
});
