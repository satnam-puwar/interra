import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NotificationJob } from '@domain/types/jobs';
import { CosmosNotificationJobRepository } from './notification-job.repository';

interface MockContainer {
  create: (...args: unknown[]) => unknown;
  query: (...args: unknown[]) => unknown;
  replace: (...args: unknown[]) => unknown;
}
interface MockDb {
  container: (name: string) => MockContainer;
}
interface MockCosmos {
  getDatabase: () => MockDb;
}

function createMockCosmos(): {
  cosmos: MockCosmos;
  mockCreate: ReturnType<typeof vi.fn>;
  mockQuery: ReturnType<typeof vi.fn>;
  mockReplace: ReturnType<typeof vi.fn>;
  container: ReturnType<typeof vi.fn>;
} {
  const mockCreate = vi.fn();
  const mockQuery = vi.fn();
  const mockReplace = vi.fn();

  const container = vi.fn().mockReturnValue({
    create: mockCreate,
    query: mockQuery,
    replace: mockReplace,
  });

  const db: MockDb = { container };

  const cosmos: MockCosmos = {
    getDatabase: vi.fn().mockReturnValue(db),
  };

  return { cosmos, mockCreate, mockQuery, mockReplace, container };
}

describe('CosmosNotificationJobRepository', () => {
  let baseJob: NotificationJob;

  beforeEach(() => {
    baseJob = {
      id: 'job-1',
      incidentId: 'incident-1',
      userId: 'user-1',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as NotificationJob;
  });

  it('createIdempotent creates when shardId already present (no compute path)', async () => {
    const { cosmos, mockCreate } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);

    const jobWithShard: NotificationJob = { ...baseJob, shardId: 3 } as NotificationJob;
    mockCreate.mockResolvedValueOnce(undefined);

    const result = await repo.createIdempotent(jobWithShard);

    expect(result).toEqual(jobWithShard);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate.mock.calls[0][0]).toMatchObject({ shardId: 3 });
  });

  it('createIdempotent returns existing on conflict (covers 409 path and getById)', async () => {
    const { cosmos, mockCreate, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);

    // simulate conflict on create
    mockCreate.mockRejectedValueOnce({ code: 409 });
    // simulate getById returning one resource
    const existing: NotificationJob = { ...baseJob, shardId: 1 } as NotificationJob;
    mockQuery.mockResolvedValueOnce({ resources: [existing] });

    const result = await repo.createIdempotent({ ...baseJob } as NotificationJob);

    expect(result).toEqual(existing);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('exists returns true when a matching job is found', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);

    mockQuery.mockResolvedValueOnce({ resources: [{ id: 'x' }] });

    const exists = await repo.exists('user-1', 'incident-1');
    expect(exists).toBe(true);
  });

  it('exists returns false when no job is found', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);

    mockQuery.mockResolvedValueOnce({ resources: [] });

    const exists = await repo.exists('user-1', 'incident-1');
    expect(exists).toBe(false);
  });

  it('updateStatus returns early when job not found', async () => {
    const { cosmos } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);
    vi.spyOn(repo, 'getById').mockResolvedValue(null);
    await expect(repo.updateStatus('missing', 'DONE')).resolves.toBeUndefined();
  });

  it('updateStatus does not set errorMessage when undefined/empty', async () => {
    const { cosmos } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);

    const job = {
      id: 'j4',
      userId: 'u4',
      incidentId: 'i4',
      shardId: 2,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _etag: 'etag',
    } as any;

    vi.spyOn(repo, 'getById').mockResolvedValue(job);
    const replaceSpy = vi.fn().mockResolvedValue(undefined);
    // swap container to include replace spy
    (cosmos.getDatabase() as any).container = vi.fn().mockReturnValue({
      replace: replaceSpy,
    });

    await repo.updateStatus('j4', 'DONE', '');

    const [[, updatedJob]] = replaceSpy.mock.calls;
    expect('errorMessage' in updatedJob).toBe(false);
  });

  it('createIdempotent rethrows non-409 errors', async () => {
    const { cosmos } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);
    const err = Object.assign(new Error('boom'), { code: 500 });
    vi.spyOn(repo, 'create').mockRejectedValue(err);
    await expect(repo.createIdempotent({ id: 'x' } as any)).rejects.toBe(err);
  });

  it('getById returns null when no document found', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);
    mockQuery.mockResolvedValueOnce({ resources: [] });
    const found = await repo.getById('missing');
    expect(found).toBeNull();
  });

  it('getByShard returns resources ordered by createdAt (delegated to query)', async () => {
    const { cosmos } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);
    const rows = [
      { id: 'a', shardId: 1, status: 'PENDING', createdAt: '2024-01-01T00:00:00Z' },
      { id: 'b', shardId: 1, status: 'PENDING', createdAt: '2024-01-02T00:00:00Z' },
    ];
    // Override container to return our rows
    (cosmos.getDatabase() as any).container = vi.fn().mockReturnValue({
      query: vi.fn().mockResolvedValue({ resources: rows }),
    });
    const result = await repo.getByShard(1, 'PENDING', 10);
    expect(result).toEqual(rows as any);
  });

  it('updateStatus sets errorMessage when provided', async () => {
    const { cosmos } = createMockCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos as unknown as any);
    const job = {
      id: 'j5',
      userId: 'u5',
      incidentId: 'i5',
      shardId: 4,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _etag: 'etag',
    } as any;
    vi.spyOn(repo, 'getById').mockResolvedValue(job);
    const replaceSpy = vi.fn().mockResolvedValue(undefined);
    (cosmos.getDatabase() as any).container = vi.fn().mockReturnValue({ replace: replaceSpy });
    await repo.updateStatus('j5', 'FAILED', 'boom');
    const [[, updatedJob]] = replaceSpy.mock.calls;
    expect(updatedJob.errorMessage).toBe('boom');
  });
});
