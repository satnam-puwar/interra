import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgNotificationJobRepository } from './notification-job.repo.pg';
import type { NotificationJob } from '@domain/types/jobs';
import type { ProximityDatabase } from '@infrastructure/database';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { PgIncidentRepository } from './incident.repo.pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import type { NotificationJobEvent } from '@domain/types/notification-events';

describe('PgNotificationJobRepository (integration)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let db: Kysely<ProximityDatabase>;
  let repo: PgNotificationJobRepository;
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
    repo = new PgNotificationJobRepository(db);
    incidentRepo = new PgIncidentRepository(db);
  });

  afterEach(async () => {
    await db?.destroy?.().catch(() => undefined);
  });

  it('create() inserts job with computed shardId when not provided', async () => {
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
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000001', // Will be ignored, auto-generated
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    // Find the created job by userId/incidentId since ID is auto-generated
    const found = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(found).not.toBeNull();
    expect(found?.id).toBeDefined(); // ID is auto-generated
    expect(found?.userId).toBe(userId);
    expect(found?.incidentId).toBe(incident.incidentId.attributes.value);
    expect(found?.status).toBe('PENDING');
    expect(typeof found?.shardId).toBe('number');
    expect(found?.shardId).toBeGreaterThanOrEqual(0);
  });

  it('create() publishes notification.job.created event when publisher is provided', async () => {
    const mockPublisher: INotificationPublisher = {
      publish: vi.fn().mockResolvedValue(undefined),
      healthCheck: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const repoWithPublisher = new PgNotificationJobRepository(db, mockPublisher);

    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000010'),
        name: 'Test Incident Publisher',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000010';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000010',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repoWithPublisher.create(job);

    // Verify publisher was called
    expect(mockPublisher.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = (mockPublisher.publish as ReturnType<typeof vi.fn>).mock.calls[0][0] as NotificationJobEvent;
    expect(publishedEvent.eventType).toBe('notification.job.created');
    expect(publishedEvent.userId).toBe(userId);
    expect(publishedEvent.incidentId).toBe(incident.incidentId.attributes.value);
    expect(publishedEvent.status).toBe('PENDING');
    expect(publishedEvent.jobId).toBeDefined();
    expect(publishedEvent.occurredAt).toBeDefined();
  });

  it('create() succeeds even if publisher fails', async () => {
    const mockPublisher: INotificationPublisher = {
      publish: vi.fn().mockRejectedValue(new Error('Publish failed')),
      healthCheck: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const repoWithPublisher = new PgNotificationJobRepository(db, mockPublisher);

    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000011'),
        name: 'Test Incident Publisher Fail',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000011';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000011',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Should not throw even if publisher fails
    await expect(repoWithPublisher.create(job)).resolves.toBeUndefined();

    // Verify job was still created
    const found = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(found).not.toBeNull();
    expect(found?.status).toBe('PENDING');
  });

  it('createIdempotent() creates when shardId already present', async () => {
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

    const jobWithShard: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000002',
      userId: '10000000-0000-4000-8000-000000000002',
      incidentId: incident.incidentId.attributes.value,
      shardId: 3,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const result = await repo.createIdempotent(jobWithShard);
    expect(result).not.toBeNull();
    expect(result?.shardId).toBe(3);
  });

  it('createIdempotent() returns existing on conflict', async () => {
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
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000003', // Will be ignored, auto-generated
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Create first time
    await repo.create(job);

    // Try to create again (should return existing)
    const result = await repo.createIdempotent(job);
    expect(result).not.toBeNull();
    expect(result?.id).toBeDefined(); // ID is auto-generated
    expect(result?.userId).toBe(userId);
  });

  it('exists() returns true when a matching job is found', async () => {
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
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000004',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    const exists = await repo.exists(userId, incident.incidentId.attributes.value);
    expect(exists).toBe(true);
  });

  it('exists() returns false when no job is found', async () => {
    const exists = await repo.exists('10000000-0000-4000-8000-ffffffffffff', '00000000-0000-4000-8000-ffffffffffff');
    expect(exists).toBe(false);
  });

  it('exists() returns false for DONE status jobs', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000005'),
        name: 'Test Incident 5',
        location: 'POINT(2.3522 48.8566)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000005';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000005',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'DONE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    const exists = await repo.exists(userId, incident.incidentId.attributes.value);
    expect(exists).toBe(false);
  });

  it('updateStatus() returns early when job not found', async () => {
    await expect(repo.updateStatus('00000000-0000-4000-8000-ffffffffffff', 'DONE')).resolves.toBeUndefined();
  });

  it('updateStatus() does not set errorMessage when undefined/empty', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000006'),
        name: 'Test Incident 6',
        location: 'POINT(151.2093 -33.8688)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000006';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000006', // Will be ignored, auto-generated
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    // Get the actual generated ID
    const created = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(created).not.toBeNull();
    const jobId = created!.id;

    await repo.updateStatus(jobId, 'DONE', '');

    const updated = await repo.getById(jobId);
    expect(updated?.status).toBe('DONE');
    expect(updated?.errorMessage).toBeUndefined();
  });

  it('updateStatus() sets errorMessage when provided', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000007'),
        name: 'Test Incident 7',
        location: 'POINT(-46.6333 -23.5505)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000007';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000007', // Will be ignored, auto-generated
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    // Get the actual generated ID
    const created = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(created).not.toBeNull();
    const jobId = created!.id;

    await repo.updateStatus(jobId, 'FAILED', 'boom');

    const updated = await repo.getById(jobId);
    expect(updated?.status).toBe('FAILED');
    expect(updated?.errorMessage).toBe('boom');
  });

  it('updateStatus() publishes notification.job.updated event when publisher is provided', async () => {
    const mockPublisher: INotificationPublisher = {
      publish: vi.fn().mockResolvedValue(undefined),
      healthCheck: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const repoWithPublisher = new PgNotificationJobRepository(db, mockPublisher);

    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000012'),
        name: 'Test Incident Update Publisher',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000012';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000012',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repoWithPublisher.create(job);

    // Get the actual generated ID
    const created = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(created).not.toBeNull();
    const jobId = created!.id;

    // Clear previous publish calls
    vi.clearAllMocks();

    await repoWithPublisher.updateStatus(jobId, 'PROCESSING');

    // Verify publisher was called with update event
    expect(mockPublisher.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = (mockPublisher.publish as ReturnType<typeof vi.fn>).mock.calls[0][0] as NotificationJobEvent;
    expect(publishedEvent.eventType).toBe('notification.job.updated');
    expect(publishedEvent.jobId).toBe(jobId);
    expect(publishedEvent.userId).toBe(userId);
    expect(publishedEvent.incidentId).toBe(incident.incidentId.attributes.value);
    expect(publishedEvent.status).toBe('PROCESSING');
    expect(publishedEvent.occurredAt).toBeDefined();
  });

  it('updateStatus() succeeds even if publisher fails', async () => {
    const mockPublisher: INotificationPublisher = {
      publish: vi.fn().mockRejectedValue(new Error('Publish failed')),
      healthCheck: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const repoWithPublisher = new PgNotificationJobRepository(db, mockPublisher);

    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000013'),
        name: 'Test Incident Update Publisher Fail',
        location: 'POINT(-122.4194 37.7749)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000013';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000013',
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repoWithPublisher.create(job);

    // Get the actual generated ID
    const created = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(created).not.toBeNull();
    const jobId = created!.id;

    // Should not throw even if publisher fails
    await expect(repoWithPublisher.updateStatus(jobId, 'DONE')).resolves.toBeUndefined();

    // Verify status was still updated
    const updated = await repoWithPublisher.getById(jobId);
    expect(updated?.status).toBe('DONE');
  });

  it('getById() returns null when no document found', async () => {
    const found = await repo.getById('00000000-0000-4000-8000-ffffffffffff');
    expect(found).toBeNull();
  });

  it('getByShard() returns resources ordered by createdAt', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000008'),
        name: 'Test Incident 8',
        location: 'POINT(-73.935242 40.73061)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId1 = '10000000-0000-4000-8000-000000000081';
    const userId2 = '10000000-0000-4000-8000-000000000082';
    const job1: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000081', // Will be ignored, auto-generated
      userId: userId1,
      incidentId: incident.incidentId.attributes.value,
      shardId: 1,
      status: 'PENDING',
      createdAt: new Date('2024-01-01T00:00:00Z').toISOString(),
      updatedAt: new Date('2024-01-01T00:00:00Z').toISOString(),
    };

    const job2: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000082', // Will be ignored, auto-generated
      userId: userId2,
      incidentId: incident.incidentId.attributes.value,
      shardId: 1,
      status: 'PENDING',
      createdAt: new Date('2024-01-02T00:00:00Z').toISOString(),
      updatedAt: new Date('2024-01-02T00:00:00Z').toISOString(),
    };

    await repo.create(job1);
    await repo.create(job2);

    const result = await repo.getByShard(1, 'PENDING', 10);
    expect(result.length).toBeGreaterThanOrEqual(2);
    // Find jobs by userId since IDs are auto-generated
    const foundJob1 = result.find(j => j.userId === userId1);
    const foundJob2 = result.find(j => j.userId === userId2);
    expect(foundJob1).toBeDefined();
    expect(foundJob2).toBeDefined();
    // Verify ordering (job1 should come before job2 based on createdAt)
    const foundJobs = result.filter(j => j.userId === userId1 || j.userId === userId2);
    expect(foundJobs[0].userId).toBe(userId1);
    expect(foundJobs[1].userId).toBe(userId2);
  });

  it('updateStatus() handles optimistic concurrency with version', async () => {
    const incident = await incidentRepo.create(
      {
        tenantId: new UUID('00000000-0000-4000-8000-000000000009'),
        name: 'Test Incident 9',
        location: 'POINT(139.691711 35.689487)',
        radiusMeters: 1000,
        status: 'active',
      },
      actorId,
    );

    const userId = '10000000-0000-4000-8000-000000000009';
    const job: NotificationJob = {
      id: '00000000-0000-4000-8000-000000000009', // Will be ignored, auto-generated
      userId: userId,
      incidentId: incident.incidentId.attributes.value,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.create(job);

    // Get the actual generated ID
    const created = await db
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', userId)
      .where('incidentId', '=', incident.incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    expect(created).not.toBeNull();
    const jobId = created!.id;

    // First update should succeed
    await repo.updateStatus(jobId, 'PROCESSING');
    const firstUpdate = await repo.getById(jobId);
    expect(firstUpdate?.status).toBe('PROCESSING');

    // Second update should also succeed (version increments)
    await repo.updateStatus(jobId, 'DONE');
    const secondUpdate = await repo.getById(jobId);
    expect(secondUpdate?.status).toBe('DONE');
  });
});
