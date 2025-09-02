import { describe, it, beforeEach, afterAll, afterEach, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { PublicUsersDB } from '../database/database';
import { LocationRepository } from './location-repo';
import { Location } from '@domain/entities/location';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

function buildLocation(
  overrides: Partial<{
    userId: UUID;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    radiusMiles: number;
    isPrimary: boolean;
  }> = {},
): Location {
  const base = {
    userId: overrides.userId ?? new UUID(),
    name: overrides.name ?? 'Home',
    address: overrides.address ?? '123 Test St',
    latitude: overrides.latitude ?? 37.7749,
    longitude: overrides.longitude ?? -122.4194,
    radiusMiles: overrides.radiusMiles ?? 10,
    isPrimary: overrides.isPrimary ?? false,
  } as const;
  return Location.create(base);
}

async function insertUser(
  db: Kysely<PublicUsersDB>,
  opts: Partial<{ id: UUID; email: string }> = {},
): Promise<UUID> {
  const id = opts.id ?? new UUID();
  const email = opts.email ?? `loc-user-${new UUID().attributes.value}@example.com`;
  await db
    .insertInto('public_users.users')
    .values({
      id: id.attributes.value,
      email,
      password: 'password123',
      firstName: 'Loc',
      lastName: 'User',
      isActive: true,
      lastLoginAt: null,
    } as any)
    .execute();
  return id;
}

describe('LocationRepository (public-users)', async () => {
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
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new LocationRepository(db);
  });

  it('saves a new location and retrieves by id and user id', async () => {
    const userId = await insertUser(db);
    const loc = buildLocation({ userId });
    const saved = await repo.save(loc);
    expect(saved).toBeInstanceOf(Location);

    const byId = await repo.getById(saved.id);
    expect(byId).not.toBeNull();
    expect(byId?.attributes.name).toBe(loc.attributes.name);

    const byUser = await repo.getByUserId(saved.attributes.userId);
    expect(byUser.length).toBe(1);
    expect(byUser[0].id.attributes.value).toBe(saved.id.attributes.value);
  });

  it('updates an existing location (name & geometry)', async () => {
    const userId = await insertUser(db);
    const loc = await repo.save(buildLocation({ userId, name: 'Original', address: 'Addr1' }));

    loc.updateName('Updated Name');
    loc.updateLocationGeometry({
      latitude: 40.0,
      longitude: -70.0,
      radiusMiles: 25,
      address: 'Addr2',
    });
    const updated = await repo.save(loc);

    expect(updated.attributes.name).toBe('Updated Name');
    expect(updated.attributes.latitude).toBe(40.0);
    expect(updated.attributes.longitude).toBe(-70.0);
    expect(updated.attributes.radiusMiles).toBe(25);
    expect(updated.attributes.address).toBe('Addr2');

    const reloaded = await repo.getById(updated.id);
    expect(reloaded?.attributes.name).toBe('Updated Name');
  });

  it('enforces single primary location per user when creating a new primary', async () => {
    const userId = await insertUser(db);
    const primary1 = await repo.save(buildLocation({ userId, isPrimary: true, name: 'Primary1' }));
    expect(primary1.attributes.isPrimary).toBe(true);

    const primary2 = await repo.save(buildLocation({ userId, isPrimary: true, name: 'Primary2' }));
    expect(primary2.attributes.isPrimary).toBe(true);

    const reloaded1 = await repo.getById(primary1.id);
    const reloaded2 = await repo.getById(primary2.id);
    expect(reloaded1?.attributes.isPrimary).toBe(false);
    expect(reloaded2?.attributes.isPrimary).toBe(true);

    const all = await repo.getByUserId(userId);
    const primaryCount = all.filter(l => l.attributes.isPrimary).length;
    expect(primaryCount).toBe(1);
  });

  it('enforces single primary when updating an existing location to primary', async () => {
    const userId = await insertUser(db);
    const loc1 = await repo.save(buildLocation({ userId, isPrimary: false, name: 'L1' }));
    const loc2 = await repo.save(buildLocation({ userId, isPrimary: false, name: 'L2' }));

    loc2.updatePrimaryStatus(true);
    const updated2 = await repo.save(loc2);
    expect(updated2.attributes.isPrimary).toBe(true);

    const reloaded1 = await repo.getById(loc1.id);
    const reloaded2 = await repo.getById(loc2.id);
    expect(reloaded1?.attributes.isPrimary).toBe(false);
    expect(reloaded2?.attributes.isPrimary).toBe(true);
  });

  it('getByUserId returns all locations for a user', async () => {
    const userId = await insertUser(db);
    await repo.save(buildLocation({ userId, name: 'A' }));
    await repo.save(buildLocation({ userId, name: 'B' }));
    await repo.save(buildLocation({ userId, name: 'C' }));

    const all = await repo.getByUserId(userId);
    const names = all.map(l => l.attributes.name).sort();
    expect(names).toEqual(['A', 'B', 'C']);
  });

  it('delete removes a location', async () => {
    const userId = await insertUser(db);
    const loc = await repo.save(buildLocation({ userId }));
    const before = await repo.getById(loc.id);
    expect(before).not.toBeNull();

    const result = await repo.delete(loc.id);
    expect(result).toBe(true);

    const after = await repo.getById(loc.id);
    expect(after).toBeNull();
  });

  it('delete throws NotFoundError for non-existent id', async () => {
    const id = new UUID();
    await expect(repo.delete(id)).rejects.toBeInstanceOf(NotFoundError);
  });
});
