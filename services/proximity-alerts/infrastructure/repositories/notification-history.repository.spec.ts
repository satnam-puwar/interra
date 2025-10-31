import { describe, it, expect, vi } from 'vitest';
import { CosmosNotificationHistoryRepository } from './notification-history.repository';

describe('CosmosNotificationHistoryRepository', () => {
  const makeCosmos = (): { cosmos: any; db: any; container: any } => {
    const container = {
      create: vi.fn().mockResolvedValue(undefined),
      query: vi.fn(),
    } as any;
    const db = { container: vi.fn().mockReturnValue(container) } as any;
    const cosmos = { getDatabase: vi.fn().mockReturnValue(db) } as any;
    return { cosmos, db, container };
  };

  it('exists returns true when a row exists and false when not', async () => {
    const { cosmos, container } = makeCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos);

    container.query.mockResolvedValueOnce({ resources: [{}] });
    await expect(repo.exists('u1', 'i1')).resolves.toBe(true);

    container.query.mockResolvedValueOnce({ resources: [] });
    await expect(repo.exists('u2', 'i2')).resolves.toBe(false);
  });

  it('get returns history row or null and create delegates to container', async () => {
    const { cosmos, container } = makeCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos);

    const history = {
      id: 'h1',
      userId: 'u1',
      incidentId: 'i1',
      deliveredAt: new Date().toISOString(),
      provider: 'test',
      status: 'SUCCESS' as const,
    };

    container.query.mockResolvedValueOnce({ resources: [history] });
    await expect(repo.get('u1', 'i1')).resolves.toEqual(history);

    container.query.mockResolvedValueOnce({ resources: [] });
    await expect(repo.get('u2', 'i2')).resolves.toBeNull();

    await repo.create(history as any);
    expect(container.create).toHaveBeenCalledWith(history);
  });
});
