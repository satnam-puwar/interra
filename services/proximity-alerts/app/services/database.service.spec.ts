import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '@infrastructure/services/database.service';

describe('DatabaseService (with Testcontainers Postgres)', () => {
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let connectionString: string;
  let svc: DatabaseService | undefined;

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    const { host, port, user, password, database } = snapshot.connectionConfig;
    connectionString = `postgresql://${user}:${password}@${host}:${port}/${database}`;
  }, 60000);

  afterAll(async () => {
    if (snapshot?.pgContainer != null) await snapshot.pgContainer.stop();
  });

  beforeEach(async () => {
    await snapshot.pgContainer.restoreSnapshot();
    svc = undefined;
  });

  afterEach(async () => {
    if (svc != null) await svc.close();
    vi.restoreAllMocks();
  });

  it('healthCheck returns true on success', async () => {
    svc = new DatabaseService(connectionString);
    await expect(svc.healthCheck()).resolves.toBe(true);
  });

  it('healthCheck returns false on connection error', async () => {
    const badSvc = new DatabaseService('postgresql://invalid:invalid@127.0.0.1:9999/doesnotexist');
    await expect(badSvc.healthCheck()).resolves.toBe(false);
    await badSvc.close();
  });

  it('close destroys both connections', async () => {
    const destroySpy = vi.spyOn(
      Kysely.prototype as unknown as { destroy: () => Promise<void> },
      'destroy',
    );
    const local = new DatabaseService(connectionString);
    await local.close();
    expect(destroySpy).toHaveBeenCalledTimes(2);
  });
});
