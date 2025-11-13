import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgReverseGeofenceIndexRepository } from './reverse-geofence-index.repo.pg';
import { PgIncidentRepository } from './incident.repo.pg';
import { PgLocationOfInterestRepository } from './location-of-interest.repo.pg';
import type { CreateReverseGeofenceIndexPayload } from '@domain/interfaces/reverse-geofence-service';

let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
let db: Kysely<ProximityDatabase>;
let repo: PgReverseGeofenceIndexRepository;
let incidentRepo: PgIncidentRepository;
let loiRepo: PgLocationOfInterestRepository;
const actorId = new UUID('ffffffff-ffff-4fff-8fff-ffffffffffff'); // Test actor ID

describe('PgReverseGeofenceIndexRepository (integration)', () => {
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
    repo = new PgReverseGeofenceIndexRepository(db);
    incidentRepo = new PgIncidentRepository(db);
    loiRepo = new PgLocationOfInterestRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('create maps returned row to domain object', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0'),
        name: 'Inc A',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 100,
        status: 'active',
      },
      actorId,
    );

    const payload: CreateReverseGeofenceIndexPayload = {
      incidentId: incident.incidentId,
      loiId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
      userId: new UUID('11111111-1111-4111-8111-111111111111'),
      distanceMeters: 12,
      incidentCreationTimestamp: new Date('2024-01-02T00:00:00.000Z'),
    };

    const created = await repo.create(payload);

    expect(created.incidentId.attributes.value).toBe(incident.incidentId.attributes.value);
    expect(created.loiId.attributes.value).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1');
    expect(created.userId.attributes.value).toBe('11111111-1111-4111-8111-111111111111');
    expect(created.distanceMeters).toBe(12);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);
  });

  it('create requires incidentCreationTimestamp', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21'),
        name: 'Inc B',
        location: 'POINT(-73.9851 40.7589)',
        radiusMeters: 200,
        status: 'active',
      },
      actorId,
    );

    const created = await repo.create({
      incidentId: incident.incidentId,
      loiId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'),
      userId: new UUID('11111111-1111-4111-8111-111111111112'),
      distanceMeters: 99,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
    });

    expect(created.distanceMeters).toBe(99);
    expect(created.incidentCreationTimestamp).toBeInstanceOf(Date);
    expect(created.incidentCreationTimestamp).toEqual(incident.incidentCreationTimestamp);
  });

  it('getBy* methods map to domain objects', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'),
        name: 'Inc C',
        location: 'POINT(-118.2437 34.0522)',
        radiusMeters: 300,
        status: 'active',
      },
      actorId,
    );

    const u = new UUID('11111111-1111-4111-8111-111111111113');
    const l = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3');

    await repo.create({
      incidentId: incident.incidentId,
      loiId: l,
      userId: u,
      distanceMeters: 5,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
    });

    const byUser = await repo.getByUserId(u);
    const byIncident = await repo.getByIncidentId(incident.incidentId);
    const byLoi = await repo.getByLoiId(l);

    expect(byUser).toHaveLength(1);
    expect(byIncident).toHaveLength(1);
    expect(byLoi).toHaveLength(1);
  });

  it('delete methods return affected counts', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'),
        name: 'Inc D',
        location: 'POINT(-0.1278 51.5074)',
        radiusMeters: 400,
        status: 'active',
      },
      actorId,
    );
    const u = new UUID('11111111-1111-4111-8111-111111111114');
    const l = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4');
    await repo.create({
      incidentId: incident.incidentId,
      loiId: l,
      userId: u,
      distanceMeters: 20,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
    });

    await expect(repo.deleteByIncidentId(incident.incidentId)).resolves.toBeGreaterThan(0);

    const incident2 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4'),
        name: 'Inc E',
        location: 'POINT(2.3522 48.8566)',
        radiusMeters: 500,
        status: 'active',
      },
      actorId,
    );
    await repo.create({
      incidentId: incident2.incidentId,
      loiId: l,
      userId: u,
      distanceMeters: 20,
      incidentCreationTimestamp: incident2.incidentCreationTimestamp,
    });
    await expect(repo.deleteByLoiId(l)).resolves.toBeGreaterThan(0);

    const incident3 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5'),
        name: 'Inc F',
        location: 'POINT(151.2093 -33.8688)',
        radiusMeters: 600,
        status: 'active',
      },
      actorId,
    );
    const u2 = new UUID('11111111-1111-4111-8111-111111111115');
    await repo.create({
      incidentId: incident3.incidentId,
      loiId: l,
      userId: u2,
      distanceMeters: 30,
      incidentCreationTimestamp: incident3.incidentCreationTimestamp,
    });
    await expect(repo.deleteByUserId(u2)).resolves.toBeGreaterThan(0);

    const incident4 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6'),
        name: 'Inc G',
        location: 'POINT(-46.6333 -23.5505)',
        radiusMeters: 700,
        status: 'active',
      },
      actorId,
    );
    const u3 = new UUID('11111111-1111-4111-8111-111111111116');
    const l3 = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6');
    await repo.create({
      incidentId: incident4.incidentId,
      loiId: l3,
      userId: u3,
      distanceMeters: 40,
      incidentCreationTimestamp: incident4.incidentCreationTimestamp,
    });
    await expect(repo.deleteByLoiAndUser(l3, u3)).resolves.toBeGreaterThan(0);
  });

  it('maps getActiveIncidentsForUser rows to domain objects (joins only active incidents)', async () => {
    const user = new UUID('11111111-1111-4111-8111-111111111117');
    const loi = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb7');

    const activeIncident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7'),
        name: 'Active',
        location: 'POINT(-73.935242 40.73061)',
        radiusMeters: 800,
        status: 'active',
      },
      actorId,
    );
    const endedIncident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8'),
        name: 'Ended',
        location: 'POINT(-0.118092 51.509865)',
        radiusMeters: 800,
        status: 'inactive',
        endedAt: new Date('2020-01-01T00:00:00.000Z'),
      },
      actorId,
    );

    await repo.create({
      incidentId: activeIncident.incidentId,
      loiId: loi,
      userId: user,
      distanceMeters: 42,
      incidentCreationTimestamp: activeIncident.incidentCreationTimestamp,
    });
    await repo.create({
      incidentId: endedIncident.incidentId,
      loiId: loi,
      userId: user,
      distanceMeters: 99,
      incidentCreationTimestamp: endedIncident.incidentCreationTimestamp,
    });

    const res = await repo.getActiveIncidentsForUser(user);
    expect(res).toHaveLength(1);
    expect(res[0].incidentId.attributes.value).toBe(activeIncident.incidentId.attributes.value);
    expect(res[0].loiId.attributes.value).toBe(loi.attributes.value);
    expect(res[0].distanceMeters).toBe(42);
  });

  it('maps getIncidentsForLoi rows to domain objects (filters by loi and active only)', async () => {
    const user = new UUID('11111111-1111-4111-8111-111111111118');
    const loi = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb8');

    const activeIncident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9'),
        name: 'Active2',
        location: 'POINT(-118.243683 34.052235)',
        radiusMeters: 900,
        status: 'active',
      },
      actorId,
    );
    const endedIncident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab0'),
        name: 'Ended2',
        location: 'POINT(139.691711 35.689487)',
        radiusMeters: 900,
        status: 'inactive',
        endedAt: new Date('2020-01-01T00:00:00.000Z'),
      },
      actorId,
    );

    await repo.create({
      incidentId: activeIncident.incidentId,
      loiId: loi,
      userId: user,
      distanceMeters: 7,
      incidentCreationTimestamp: activeIncident.incidentCreationTimestamp,
    });
    await repo.create({
      incidentId: endedIncident.incidentId,
      loiId: loi,
      userId: user,
      distanceMeters: 13,
      incidentCreationTimestamp: endedIncident.incidentCreationTimestamp,
    });

    const res = await repo.getIncidentsForLoi(loi, user);
    expect(res).toHaveLength(1);
    expect(res[0].incidentId.attributes.value).toBe(activeIncident.incidentId.attributes.value);
    expect(res[0].distanceMeters).toBe(7);
  });

  it('replaceForLoiUser deletes previous and inserts new entries; supports empty entries', async () => {
    const loi = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb9');
    const user = new UUID('11111111-1111-4111-8111-111111111119');

    const inc1 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab1'),
        name: 'R1',
        location: 'POINT(12.4924 41.8902)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );
    const inc2 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab2'),
        name: 'R2',
        location: 'POINT(103.8198 1.3521)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    await repo.replaceForLoiUser(loi, user, [
      {
        incidentId: inc1.incidentId,
        distanceMeters: 11,
        incidentCreationTimestamp: inc1.incidentCreationTimestamp,
      },
      {
        incidentId: inc2.incidentId,
        distanceMeters: 22,
        incidentCreationTimestamp: inc2.incidentCreationTimestamp,
      },
    ]);

    const after = await repo.getByLoiId(loi);
    expect(after.map(a => a.incidentId.attributes.value).sort()).toEqual(
      [inc1.incidentId.attributes.value, inc2.incidentId.attributes.value].sort(),
    );

    await repo.replaceForLoiUser(loi, user, []);
    const cleared = await repo.getByLoiId(loi);
    expect(cleared).toHaveLength(0);
  });

  it('delete methods handle different return value types', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab2'),
        name: 'Test Incident',
        location: 'POINT(0 0)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const loi = await loiRepo.create(
      {
        userId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab3'),
        name: 'Test LOI',
        location: 'POINT(0 0)',
        radiusMeters: 1000,
        enabled: true,
      },
      actorId,
    );

    const user = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab4');

    await repo.create({
      incidentId: incident.incidentId,
      loiId: loi.loiId,
      userId: user,
      distanceMeters: 100,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
    });

    const deletedByIncident = await repo.deleteByIncidentId(incident.incidentId);
    expect(deletedByIncident).toBeGreaterThan(0);

    const incident2 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab5'),
        name: 'Inc F',
        location: 'POINT(151.2093 -33.8688)',
        radiusMeters: 600,
        status: 'active',
      },
      actorId,
    );
    const u2 = new UUID('11111111-1111-4111-8111-111111111115');
    await repo.create({
      incidentId: incident2.incidentId,
      loiId: loi.loiId,
      userId: u2,
      distanceMeters: 30,
      incidentCreationTimestamp: incident2.incidentCreationTimestamp,
    });
    await expect(repo.deleteByUserId(u2)).resolves.toBeGreaterThanOrEqual(0);

    const notDeleted = await repo.deleteByIncidentId(new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab5'));
    expect(notDeleted).toBe(0);
  });

  it('handles null result from delete operations', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab6'),
        name: 'Test Incident',
        location: 'POINT(0 0)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const loi = await loiRepo.create(
      {
        userId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab7'),
        name: 'Test LOI',
        location: 'POINT(0 0)',
        radiusMeters: 1000,
        enabled: true,
      },
      actorId,
    );

    const user = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab8');

    const deletedByIncident = await repo.deleteByIncidentId(incident.incidentId);
    expect(deletedByIncident).toBe(0);

    const deletedByLoi = await repo.deleteByLoiId(loi.loiId);
    expect(deletedByLoi).toBe(0);

    const deletedByUser = await repo.deleteByUserId(user);
    expect(deletedByUser).toBe(0);
  });

  it('replaceForIncident clears entries when provided empty list', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab9'),
        name: 'Inc To Replace',
        location: 'POINT(10 10)',
        radiusMeters: 250,
        status: 'active',
      },
      actorId,
    );
    const loi = await loiRepo.create(
      {
        userId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab10'),
        name: 'LOI',
        location: 'POINT(10 10)',
        radiusMeters: 100,
        enabled: true,
      },
      actorId,
    );

    await repo.create({
      incidentId: incident.incidentId,
      loiId: loi.loiId,
      userId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab11'),
      distanceMeters: 5,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
    });
    expect((await repo.getByIncidentId(incident.incidentId)).length).toBe(1);

    await repo.replaceForIncident(incident.incidentId, []);
    expect((await repo.getByIncidentId(incident.incidentId)).length).toBe(0);
  });
});
