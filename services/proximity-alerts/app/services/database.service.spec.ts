import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from './database.service.js';

vi.mock('pg', () => ({
  Pool: vi.fn().mockImplementation(() => ({
    // minimal shape used by PostgresDialect
    // no-ops
    end: vi.fn(),
  })),
}));

vi.mock('kysely', async (orig) => {
  const actual = await (orig as any)();
  class KyselyMock {
    static shouldFail = false;
    constructor(_: any) {}
    selectNoFrom = () => ({ executeTakeFirst: vi.fn(async () => { if ((KyselyMock as any).shouldFail) throw new Error('fail'); return { ok: 1 }; }) });
    async destroy() {}
  }
  class PostgresDialect {}
  return { ...actual, Kysely: KyselyMock, PostgresDialect };
});

describe('DatabaseService', () => {
  it('healthCheck returns true on success', async () => {
    const svc = new DatabaseService('postgres://local');
    await expect(svc.healthCheck()).resolves.toBe(true);
  });

  it('healthCheck returns false on error', async () => {
    const mod = await import('kysely');
    (mod as any).Kysely.shouldFail = true;
    const svc = new DatabaseService('postgres://local');
    await expect(svc.healthCheck()).resolves.toBe(false);
    (mod as any).Kysely.shouldFail = false;
  });

  it('close destroys both connections', async () => {
    const mod = await import('kysely');
    const destroySpy = vi.spyOn((mod as any).Kysely.prototype, 'destroy');
    const svc = new DatabaseService('postgres://local');
    await svc.close();
    expect(destroySpy).toHaveBeenCalledTimes(2);
  });
});


