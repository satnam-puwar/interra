import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { buildDatabase } from '@infrastructure/builders/build-database';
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
    const { db, readDb } = buildDatabase({ connectionString });
    svc = new DatabaseService(db, readDb);
    await expect(svc.healthCheck()).resolves.toBe(true);
  });

  it('healthCheck returns false on connection error', async () => {
    const badConnectionString = 'postgresql://invalid:invalid@127.0.0.1:9999/doesnotexist';
    const { db, readDb } = buildDatabase({ connectionString: badConnectionString });
    const badSvc = new DatabaseService(db, readDb);
    await expect(badSvc.healthCheck()).resolves.toBe(false);
    await badSvc.close();
  });

  it('close destroys both connections', async () => {
    const { db, readDb } = buildDatabase({ connectionString });
    const destroyDbSpy = vi.spyOn(db, 'destroy');
    const destroyReadDbSpy = vi.spyOn(readDb, 'destroy');
    const local = new DatabaseService(db, readDb);
    await local.close();
    expect(destroyDbSpy).toHaveBeenCalledTimes(1);
    expect(destroyReadDbSpy).toHaveBeenCalledTimes(1);
  });
});
