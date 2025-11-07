import { describe, it, expect, vi } from 'vitest';
import { PgDatabaseService } from './pg-database-service';

function makeMockDb(executeResult: any[]) {
  const execute = vi.fn(async () => executeResult);
  const limit = vi.fn(() => ({ execute }));
  const where = vi.fn(() => ({ limit }));
  const select = vi.fn(() => ({ where }));
  const selectFrom = vi.fn(() => ({ select }));
  const destroy = vi.fn(async () => undefined);

  return {
    selectFrom,
    destroy,
  } as unknown as any;
}

describe('PgDatabaseService', () => {
  it('isHealthy returns true when cad_core schema exists', async () => {
    const mockDb = makeMockDb([{ one: 1 }]);
    const svc = new PgDatabaseService(mockDb);

    const healthy = await svc.isHealthy();
    expect(healthy).toBe(true);
    expect((mockDb.selectFrom as any).mock.calls.length).toBeGreaterThan(0);
  });

  it('isHealthy returns false when cad_core schema does not exist', async () => {
    const mockDb = makeMockDb([]);
    const svc = new PgDatabaseService(mockDb);

    const healthy = await svc.isHealthy();
    expect(healthy).toBe(false);
  });

  it('close calls destroy and resolves', async () => {
    const mockDb = makeMockDb([]);
    const svc = new PgDatabaseService(mockDb);

    await expect(svc.close()).resolves.toBeUndefined();
    expect((mockDb.destroy as any).mock.calls.length).toBe(1);
  });

  it('close swallows errors from destroy', async () => {
    const mockDb = makeMockDb([]);
    (mockDb.destroy as any).mockImplementationOnce(async () => {
      throw new Error('boom');
    });

    const svc = new PgDatabaseService(mockDb);
    await expect(svc.close()).resolves.toBeUndefined();
  });
});
