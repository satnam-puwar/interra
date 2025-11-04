import { describe, it, expect, vi } from 'vitest';
import type { NotificationHistory } from '@domain/types/jobs';
import { CosmosNotificationHistoryRepository } from './notification-history.repository';

interface MockContainer {
  create: (...args: unknown[]) => unknown;
  query: (...args: unknown[]) => unknown;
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
  container: ReturnType<typeof vi.fn>;
} {
  const mockCreate = vi.fn();
  const mockQuery = vi.fn();

  const container = vi.fn().mockReturnValue({
    create: mockCreate,
    query: mockQuery,
  });

  const db: MockDb = { container };

  const cosmos: MockCosmos = {
    getDatabase: vi.fn().mockReturnValue(db),
  };

  return { cosmos, mockCreate, mockQuery, container };
}

describe('CosmosNotificationHistoryRepository', () => {
  it('create inserts a history record', async () => {
    const { cosmos, mockCreate } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    const history = { id: 'h1' } as unknown as NotificationHistory;
    mockCreate.mockResolvedValueOnce(undefined);
    await repo.create(history);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('get returns the first matching history', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    const history = { id: 'h1' } as unknown as NotificationHistory;
    mockQuery.mockResolvedValueOnce({ resources: [history] });
    const result = await repo.get('user-1', 'incident-1');
    expect(result).toEqual(history);
  });

  it('exists returns false when no resources', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    mockQuery.mockResolvedValueOnce({ resources: [] });
    const exists = await repo.exists('user-1', 'incident-1');
    expect(exists).toBe(false);
  });

  it('exists returns true when a resource exists', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    mockQuery.mockResolvedValueOnce({ resources: [{}] });
    const exists = await repo.exists('user-2', 'incident-2');
    expect(exists).toBe(true);
  });

  it('get returns null when no matching history', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    mockQuery.mockResolvedValueOnce({ resources: [] });
    const result = await repo.get('user-x', 'incident-x');
    expect(result).toBeNull();
  });

  it('exists handles undefined resources gracefully', async () => {
    const { cosmos, mockQuery } = createMockCosmos();
    const repo = new CosmosNotificationHistoryRepository(cosmos as unknown as any);
    mockQuery.mockResolvedValueOnce({} as any);
    const exists = await repo.exists('user-undef', 'incident-undef');
    expect(exists).toBe(false);
  });
});
