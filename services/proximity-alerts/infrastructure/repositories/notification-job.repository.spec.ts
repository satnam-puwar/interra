import { describe, it, expect, vi } from 'vitest';
import { CosmosNotificationJobRepository } from './notification-job.repository';

describe('CosmosNotificationJobRepository', () => {
  const makeCosmos = (): { cosmos: any; db: any; container: any } => {
    const container = {
      create: vi.fn(),
      query: vi.fn(),
      replace: vi.fn(),
    } as any;
    const db = { container: vi.fn().mockReturnValue(container) } as any;
    const cosmos = { getDatabase: vi.fn().mockReturnValue(db) } as any;
    return { cosmos, db, container };
  };

  it('createIdempotent inserts and returns ensured job with shard', async () => {
    const { cosmos } = makeCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos);

    // Spy on create to avoid touching cosmos container directly
    const createSpy = vi.spyOn(repo, 'create').mockResolvedValue(undefined as any);

    const jobBase = {
      id: 'j1',
      userId: 'u1',
      incidentId: 'i1',
      shardId: -1,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const ensured = await repo.createIdempotent(jobBase as any);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(ensured).toBeTruthy();
    expect(ensured!.shardId).toBeGreaterThanOrEqual(0);
  });

  it('createIdempotent returns existing on 409 conflict', async () => {
    const { cosmos } = makeCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos);

    vi.spyOn(repo, 'create').mockRejectedValue({ code: 409 } as any);
    const existing = {
      id: 'j2',
      userId: 'u2',
      incidentId: 'i2',
      shardId: 1,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    vi.spyOn(repo, 'getById').mockResolvedValue(existing as any);

    const res = await repo.createIdempotent({ ...existing, shardId: -1 } as any);
    expect(res).toEqual(existing);
  });

  it('updateStatus fetches job and replaces with updated status and message', async () => {
    const { cosmos, container } = makeCosmos();
    const repo = new CosmosNotificationJobRepository(cosmos);

    const job = {
      id: 'j3',
      userId: 'u3',
      incidentId: 'i3',
      shardId: 3,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _etag: 'etag',
    } as any;

    vi.spyOn(repo, 'getById').mockResolvedValue(job);

    container.replace.mockResolvedValue(undefined);

    await repo.updateStatus('j3', 'DONE', 'ok');

    expect(container.replace).toHaveBeenCalledTimes(1);
    const [[idArg, updatedJob, shardIdArg]] = container.replace.mock.calls;
    expect(idArg).toBe('j3');
    expect(shardIdArg).toBe(String(job.shardId));
    expect(updatedJob.status).toBe('DONE');
    expect(updatedJob.errorMessage).toBe('ok');
    expect(updatedJob._etag).toBeUndefined();
  });
});
