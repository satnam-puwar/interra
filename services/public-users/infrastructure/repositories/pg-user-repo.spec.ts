import { describe, it, beforeEach, afterAll, afterEach, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { PublicUsersDB } from '../database/database';
import { PgUserRepo } from './pg-user-repo';
import { User } from '@domain/entities/user';
import { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Build a test user entity.
 * Notice: we DO NOT set createdBy here because some environments
 * (e.g. dev) may not have that column in the users table.
 */
function buildUser(overrides: Partial<Parameters<typeof User.create>[0]> = {}): User {
  const base = {
    providerId: 'local',
    password: 'password123',
    email: `user-${new UUID().attributes.value}@example.com`,
    firstName: 'Test',
    lastName: 'User',
    isActive: true,
    ...overrides,
  } as any;

  // make sure createdBy is not set unless explicitly required
  delete base.createdBy;

  return User.create(base);
}

describe('PgUserRepo (public-users)', async () => {
  let db: Kysely<PublicUsersDB>;
  let repo: PgUserRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<PublicUsersDB>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgUserRepo(db);
  });

  it('saves a new user and retrieves by id and email', async () => {
    const user = buildUser();
    const saved = await repo.save(user);
    expect(saved).toBeInstanceOf(User);

    const byId = await repo.getById(saved.id);
    expect(byId).not.toBeNull();
    expect(byId?.email).toBe(saved.email);

    const byEmail = await repo.getByEmail(saved.email);
    expect(byEmail).not.toBeNull();
    expect(byEmail?.email).toBe(saved.email);
  });

  it('updates an existing user', async () => {
    const user = buildUser({ firstName: 'Old' });
    const saved = await repo.save(user);

    // mutate domain entity
    (saved as any).attributes.firstName = 'New';
    const updated = await repo.save(saved);

    expect(updated.firstName).toBe('New');
    const reloaded = await repo.getById(updated.id);
    expect(reloaded?.firstName).toBe('New');
  });

  it('deletes a user by id', async () => {
    const user = buildUser();
    const saved = await repo.save(user);

    await repo.deleteById(saved.id);

    const byId = await repo.getById(saved.id);
    expect(byId).toBeNull();
  });
});
