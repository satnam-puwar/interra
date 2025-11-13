import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgUserPerimeterStateRepository } from './user-perimeter-state.repo.pg';
import { PgIncidentRepository } from './incident.repo.pg';
import type { UpsertUserPerimeterStatePayload } from '@domain/interfaces/user-perimeter-state.interface';

let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
let db: Kysely<ProximityDatabase>;
let repo: PgUserPerimeterStateRepository;
let incidentRepo: PgIncidentRepository;

describe('PgUserPerimeterStateRepository (integration)', () => {
  const baseUser = new UUID('11111111-1111-4111-8111-111111111111');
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
    repo = new PgUserPerimeterStateRepository(db);
    incidentRepo = new PgIncidentRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('getState returns row when present and null when missing', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001'),
        name: 'UPS A',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 100,
        status: 'active',
      },
      actorId,
    );

    await repo.upsertState({
      userId: baseUser,
      incidentId: incident.incidentId,
      isInside: true,
      distanceMeters: 10,
      enteredAt: new Date('2023-01-01T00:00:00.000Z'),
      bumpNotification: false,
      now: new Date(),
    });

    const res = await repo.getState(baseUser, incident.incidentId);
    expect(res?.userId.attributes.value).toBe(baseUser.attributes.value);
    expect(res?.incidentId.attributes.value).toBe(incident.incidentId.attributes.value);

    const none = await repo.getState(baseUser, new UUID('33333333-3333-4333-8333-333333333333'));
    expect(none).toBeNull();
  });

  it('upsertState inserts new then updates existing and maps fields', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0002'),
        name: 'UPS B',
        location: 'POINT(-73.9851 40.7589)',
        radiusMeters: 200,
        status: 'active',
      },
      actorId,
    );

    const created = await repo.upsertState({
      userId: baseUser,
      incidentId: incident.incidentId,
      isInside: true,
      distanceMeters: 10,
      enteredAt: new Date('2023-01-01T00:00:00.000Z'),
      lastNotifiedAt: new Date('2023-01-02T00:00:00.000Z'),
      notificationCount: 1,
      bumpNotification: false,
      now: new Date(),
    });
    expect(created.isInside).toBe(true);
    expect(created.distanceMeters).toBe(10);

    const updated = await repo.upsertState({
      userId: baseUser,
      incidentId: incident.incidentId,
      isInside: false,
      distanceMeters: 5,
      notificationCount: 2,
      enteredAt: created.enteredAt,
      bumpNotification: false,
      now: new Date(),
    });

    expect(updated.isInside).toBe(false);
    expect(updated.distanceMeters).toBe(5);
    expect(updated.notificationCount).toBe(2);
    const toleranceMs = 1000;
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime() - toleranceMs);
  });

  it('deleteState returns true when a row is deleted', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0003'),
        name: 'UPS C',
        location: 'POINT(-0.1278 51.5074)',
        radiusMeters: 300,
        status: 'active',
      },
      actorId,
    );
    await repo.upsertState({
      userId: baseUser,
      incidentId: incident.incidentId,
      isInside: true,
      distanceMeters: 0,
      enteredAt: new Date('2023-01-01T00:00:00.000Z'),
      bumpNotification: false,
      now: new Date(),
    });
    const deleted = await repo.deleteState(baseUser, incident.incidentId);
    expect(deleted).toBe(true);
    const fetched = await repo.getState(baseUser, incident.incidentId);
    expect(fetched).toBeNull();
  });

  it('getActiveStatesForUser returns only isInside=true states', async () => {
    const inc1 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0004'),
        name: 'UPS D1',
        location: 'POINT(2.3522 48.8566)',
        radiusMeters: 400,
        status: 'active',
      },
      actorId,
    );
    const inc2 = await incidentRepo.create(
      {
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0005'),
        name: 'UPS D2',
        location: 'POINT(151.2093 -33.8688)',
        radiusMeters: 400,
        status: 'active',
      },
      actorId,
    );

    await repo.upsertState({
      userId: baseUser,
      incidentId: inc1.incidentId,
      isInside: true,
      distanceMeters: 0,
      enteredAt: new Date('2023-01-01T00:00:00.000Z'),
      bumpNotification: false,
      now: new Date(),
    });
    await repo.upsertState({
      userId: baseUser,
      incidentId: inc2.incidentId,
      isInside: false,
      distanceMeters: 150,
      enteredAt: new Date('2023-01-03T00:00:00.000Z'),
      bumpNotification: false,
      now: new Date(),
    });

    const res = await repo.getActiveStatesForUser(baseUser);
    expect(res.length).toBe(1);
    expect(res[0].incidentId.attributes.value).toBe(inc1.incidentId.attributes.value);
    expect(res[0].isInside).toBe(true);
  });

  it('upsertState throws when userId or incidentId missing', async () => {
    await expect(repo.upsertState({} as UpsertUserPerimeterStatePayload)).rejects.toThrow(BadValueError);
    await expect(repo.upsertState({ userId: baseUser } as UpsertUserPerimeterStatePayload)).rejects.toThrow(
      BadValueError,
    );
    await expect(
      repo.upsertState({
        incidentId: new UUID('44444444-4444-4444-8444-444444444444'),
      } as UpsertUserPerimeterStatePayload),
    ).rejects.toThrow(BadValueError);
  });
});
