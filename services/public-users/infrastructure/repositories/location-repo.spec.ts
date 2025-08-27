import { describe, it, beforeEach, afterAll, afterEach, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { PublicUsersDB } from '../database/database';
import { LocationRepository } from './location-repo';
import { Location } from '@domain/entities/location';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

// Helper to build a Location domain entity
function buildLocation(overrides: Partial<Parameters<typeof Location.create>[0]> = {}): Location {
  const userId = overrides.userId ?? new UUID();
  return Location.create(
    {
      userId,
      name: overrides.name ?? 'Place',
      address: overrides.address ?? '123 Main',
      latitude: overrides.latitude ?? 10,
      longitude: overrides.longitude ?? 20,
      radiusMiles: overrides.radiusMiles ?? 1,
      isPrimary: overrides.isPrimary ?? false,
    },
    userId,
  );
}

// Helper to ensure a user exists (FK for location.user_id)
async function ensureUser(db: Kysely<PublicUsersDB>, userId: UUID): Promise<void> {
  // Minimal required columns for users table
  await db
    .insertInto('public_users.users')
    .values({
      id: userId.attributes.value,
      // These columns map via CamelCasePlugin to snake_case in the DB
      email: `${userId.attributes.value}@test.local`,
      password: 'x',
      firstName: 'Test',
      lastName: 'User',
      createdBy: userId.attributes.value,
      updatedBy: userId.attributes.value,
      lastLoginAt: null,
    })
    .execute();
}

describe('LocationRepository', async () => {
  let db: Kysely<PublicUsersDB>;
  let repo: LocationRepository;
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
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new LocationRepository(db);
  });

  describe('save (insert)', () => {
    it('persists a new location', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      const loc = buildLocation({ userId });
      const saved = await repo.save(loc);
      expect(saved).toBeInstanceOf(Location);
      expect(saved.id.attributes.value).toBe(loc.id.attributes.value);
      // Fetch raw row to validate
      const row = await db
        .selectFrom('public_users.location')
        .selectAll()
        .where('id', '=', loc.id.attributes.value)
        .executeTakeFirst();
      expect(row).toBeDefined();
      expect(row?.name).toBe(loc.attributes.name);
    });

    it('sets only one primary when inserting a new primary', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      const first = buildLocation({ userId, name: 'Home', isPrimary: true });
      const second = buildLocation({ userId, name: 'Office', isPrimary: true });

      const saved1 = await repo.save(first);
      expect(saved1.attributes.isPrimary).toBe(true);

      const saved2 = await repo.save(second);
      expect(saved2.attributes.isPrimary).toBe(true);

      // Reload first from DB to ensure primary unset
      const reloadedFirst = await repo.getById(first.id);
      expect(reloadedFirst?.attributes.isPrimary).toBe(false);
    });
  });

  describe('save (update)', () => {
    it('updates existing location fields', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      const loc = buildLocation({ userId, name: 'Old' });
      await repo.save(loc);

      // Mutate domain entity
      (loc as any).attributes.name = 'New';
      (loc as any).attributes.address = '456 Ave';
      (loc as any).attributes.latitude = 45;
      (loc as any).attributes.longitude = 90;
      (loc as any).attributes.radiusMiles = 10;
      (loc as any).attributes.isPrimary = true; // also triggers primary reset logic

      const updated = await repo.save(loc);
      expect(updated.attributes).toMatchObject({
        name: 'New',
        address: '456 Ave',
        latitude: 45,
        longitude: 90,
        radiusMiles: 10,
        isPrimary: true,
      });
    });
  });

  describe('getById', () => {
    it('returns location when found', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      const loc = buildLocation({ userId });
      await repo.save(loc);
      const found = await repo.getById(loc.id);
      expect(found).not.toBeNull();
      expect(found?.attributes.name).toBe(loc.attributes.name);
    });

    it('returns null when missing', async () => {
      const missing = await repo.getById(new UUID());
      expect(missing).toBeNull();
    });
  });

  describe('getByUserId', () => {
    it('returns all locations for a user', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      await repo.save(buildLocation({ userId, name: 'One' }));
      await repo.save(buildLocation({ userId, name: 'Two' }));
      const list = await repo.getByUserId(userId);
      expect(list.map(l => l.attributes.name).sort()).toEqual(['One', 'Two']);
    });

    it('returns empty array when none exist', async () => {
      const list = await repo.getByUserId(new UUID());
      expect(list).toEqual([]);
    });
  });

  describe('delete', () => {
    it('deletes existing location', async () => {
      const userId = new UUID();
      await ensureUser(db, userId);
      const loc = buildLocation({ userId });
      await repo.save(loc);
      const result = await repo.delete(loc.id);
      expect(result).toBe(true);
      const reloaded = await repo.getById(loc.id);
      expect(reloaded).toBeNull();
    });

    it('throws NotFoundError when deleting missing id', async () => {
      await expect(repo.delete(new UUID())).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
