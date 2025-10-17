import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseService } from '../app/services/database.service.ts';

vi.mock('pg', () => ({
  Pool: vi.fn().mockImplementation(() => ({
    end: vi.fn(),
  })),
}));

vi.mock('kysely', async orig => {
  const actual = await (orig as any)();
  class KyselyMock {
    static shouldFail = false;
    constructor(param: unknown) {
      void param;
    }

    selectNoFrom(): { executeTakeFirst: () => Promise<{ ok: number }> } {
      void this;
      return {
        executeTakeFirst: vi.fn(async (): Promise<{ ok: number }> => {
          await Promise.resolve();
          if ((KyselyMock as unknown as { shouldFail: boolean }).shouldFail)
            throw new Error('fail');
          return { ok: 1 };
        }),
      };
    }

    async destroy(): Promise<void> {
      void this;
      await Promise.resolve();
    }
  }
  class PostgresDialect {}
  return { ...actual, Kysely: KyselyMock, PostgresDialect };
});

describe('DatabaseService', () => {
  let kyselyModule: any;

  beforeEach(async () => {
    kyselyModule = await import('kysely');
    kyselyModule.Kysely.shouldFail = false;
  });

  afterEach(() => {
    kyselyModule.Kysely.shouldFail = false;
    // Restore all mocks to prevent test pollution
    vi.restoreAllMocks();
  });

  it('healthCheck returns true on success', async () => {
    const svc = new DatabaseService('postgres://local');
    await expect(svc.healthCheck()).resolves.toBe(true);
  });

  it('healthCheck returns false on error', async () => {
    kyselyModule.Kysely.shouldFail = true;
    const svc = new DatabaseService('postgres://local');
    await expect(svc.healthCheck()).resolves.toBe(false);
  });

  it('close destroys both connections', async () => {
    const destroySpy = vi.spyOn(kyselyModule.Kysely.prototype, 'destroy');
    const svc = new DatabaseService('postgres://local');
    await svc.close();
    expect(destroySpy).toHaveBeenCalledTimes(2);
  });
});
