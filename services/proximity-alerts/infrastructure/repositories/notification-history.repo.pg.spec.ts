import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgNotificationHistoryRepository } from './notification-history.repo.pg';
import type { NotificationHistory } from '@domain/types/jobs';
import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { PgIncidentRepository } from './incident.repo.pg';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('PgNotificationHistoryRepository (integration)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let db: Kysely<ProximityDatabase>;
  let repo: PgNotificationHistoryRepository;
  let incidentRepo: PgIncidentRepository;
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
    repo = new PgNotificationHistoryRepository(db);
    incidentRepo = new PgIncidentRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('create() inserts a history record', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000001'),
        name: 'Test Incident',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000001';
    const history: NotificationHistory = {
      id: 'h1',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      deliveredAt: new Date().toISOString(),
      provider: 'push',
      status: 'SUCCESS',
    };

    await repo.create(history);

    const found = await repo.get(userId, incident.incidentId.attributes.value);
    expect(found).not.toBeNull();
    expect(found?.id).toBeDefined(); // ID is auto-generated
    expect(found?.userId).toBe(userId);
    expect(found?.incidentId).toBe(incident.incidentId.attributes.value);
    expect(found?.provider).toBe('push');
    expect(found?.status).toBe('SUCCESS');
  });

  it('get() returns the first matching history ordered by deliveredAt desc', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000002'),
        name: 'Test Incident 2',
        location: 'POINT(-73.9851 40.7589)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000002';
    const history1: NotificationHistory = {
      id: 'h2a',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      deliveredAt: new Date('2024-01-01T00:00:00Z').toISOString(),
      provider: 'push',
      status: 'SUCCESS',
    };

    const history2: NotificationHistory = {
      id: 'h2b',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      deliveredAt: new Date('2024-01-02T00:00:00Z').toISOString(),
      provider: 'email',
      status: 'SUCCESS',
    };

    await repo.create(history1);
    await repo.create(history2);

    const result = await repo.get(userId, incident.incidentId.attributes.value);
    expect(result).not.toBeNull();
    // Should return the most recent one (ordered by deliveredAt desc)
    expect(result?.id).toBeDefined(); // ID is auto-generated
    expect(result?.provider).toBe('email');
  });

  it('exists() returns false when no resources', async () => {
    const exists = await repo.exists('10000000-0000-4000-8000-ffffffffffff', '00000000-0000-4000-8000-ffffffffffff');
    expect(exists).toBe(false);
  });

  it('exists() returns true when a resource exists', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000003'),
        name: 'Test Incident 3',
        location: 'POINT(-118.2437 34.0522)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000003';
    const history: NotificationHistory = {
      id: 'h3',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      deliveredAt: new Date().toISOString(),
      provider: 'push',
      status: 'SUCCESS',
    };

    await repo.create(history);

    const exists = await repo.exists(userId, incident.incidentId.attributes.value);
    expect(exists).toBe(true);
  });

  it('get() returns null when no matching history', async () => {
    const result = await repo.get('10000000-0000-4000-8000-ffffffffffff', '00000000-0000-4000-8000-ffffffffffff');
    expect(result).toBeNull();
  });

  it('create() handles optional fields', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000004'),
        name: 'Test Incident 4',
        location: 'POINT(-0.1278 51.5074)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000004';
    const history: NotificationHistory = {
      id: 'h4',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      deliveredAt: new Date().toISOString(),
      provider: 'sms',
      status: 'FAILED',
      errorMessage: 'Delivery failed',
      metadata: { attempt: 1 },
    };

    await repo.create(history);

    const found = await repo.get(userId, incident.incidentId.attributes.value);
    expect(found).not.toBeNull();
    expect(found?.errorMessage).toBe('Delivery failed');
    expect(found?.metadata).toEqual({ attempt: 1 });
  });
});
