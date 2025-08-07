import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { CamelCasePlugin } from 'kysely';

const systemUserId = new UUID();
const authId = new UUID();
const tenantId = new UUID();

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  return User.create(
    {
      authId: authId,
      tenantId: tenantId,
      firstName: 'John',
      middleName: null,
      lastName: 'Doe',
      email: 'john.doe@example.com',
      username: 'johndoe',
      isActive: true,
      ...overrides,
    },
    [],
    systemUserId,
    systemUserId
  );
}

describe('PgUserRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let userRepo: PgUserRepo;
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
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()]
    });
    userRepo = new PgUserRepo(db);

    // First create the tenant that will be referenced by users
    await db.insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value
      })
      .execute();
  });

  describe('save', () => {
    it('should save a new user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      expect(savedUser).toBeInstanceOf(User);
      expect(savedUser.attributes.email).toBe(user.attributes.email);
      expect(savedUser.attributes.username).toBe(user.attributes.username);
      expect(savedUser.attributes.authId).toStrictEqual(user.attributes.authId);
      expect(savedUser.attributes.firstName).toBe(user.attributes.firstName);
      expect(savedUser.attributes.lastName).toBe(user.attributes.lastName);
      expect(savedUser.attributes.isActive).toBe(true);
      expect(savedUser.id).toBeInstanceOf(UUID);
      expect(savedUser.createdAt).toBeInstanceOf(Date);
      expect(savedUser.updatedAt).toBeInstanceOf(Date);
    });

    it('should throw error when adding user with duplicate email', async () => {
      // Save the first user
      const user1 = createMockUser();
      await userRepo.save(user1);

      // Create a second user with the same email but new authId/username
      const user2 = createMockUser({
        authId: new UUID(),
        username: 'duplicateUser',
        email: user1.attributes.email
      });
      await expect(userRepo.save(user2))
        .rejects.toThrow();
    });

    it('should update an existing user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      const updates = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com'
      };

      user.updateName(updates.firstName, null, updates.lastName, systemUserId);
      user.attributes.email = updates.email;

      const updatedUser = await userRepo.save(user);

      expect(updatedUser.attributes.firstName).toBe(updates.firstName);
      expect(updatedUser.attributes.lastName).toBe(updates.lastName);
      expect(updatedUser.attributes.email).toBe(updates.email);
      expect(updatedUser.id.attributes.value).toBe(savedUser.id.attributes.value);

      // Verify the update persisted
      const retrievedUser = await userRepo.getById(savedUser.id);
      expect(retrievedUser?.attributes.email).toBe(updates.email);
    });
  });

  describe('getById', () => {
    it('should get user by id', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);
      const foundUser = await userRepo.getById(addedUser.id);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.email).toBe(user.attributes.email);
    });

    it('should return null when getting non-existent user', async () => {
      const nonExistentId = new UUID();
      const user = await userRepo.getById(nonExistentId);
      expect(user).toBeNull();
    });
  });

  describe('getByEmail', () => {
    it('should get user by email', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);
      const foundUser = await userRepo.getByEmail(user.attributes.email);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.email).toBe(user.attributes.email);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent email', async () => {
      const user = await userRepo.getByEmail('nonexistent@example.com');
      expect(user).toBeNull();
    });
  });

  describe('getByAuthId', () => {
    it('should get user by auth ID', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);
      const foundUser = await userRepo.getByAuthId(user.attributes.authId);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.authId).toStrictEqual(user.attributes.authId);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent auth ID', async () => {
      const nonExistentAuthId = new UUID();
      const user = await userRepo.getByAuthId(nonExistentAuthId);
      expect(user).toBeNull();
    });
  });

  describe('getByUsername', () => {
    it('should get user by username', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);
      const foundUser = await userRepo.getByUsername(user.attributes.username);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.username).toBe(user.attributes.username);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent username', async () => {
      const user = await userRepo.getByUsername('nonexistent-username');
      expect(user).toBeNull();
    });
  });
});