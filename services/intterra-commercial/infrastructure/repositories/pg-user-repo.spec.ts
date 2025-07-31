import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IntterraCommercialDB } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities/user';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { NotFoundError } from '@intterra/errors';
import { CamelCasePlugin } from 'kysely';
import type { AddUserRequest } from '@domain/interfaces/user-repo';

const systemUserId = new UUID();
const authId = new UUID();
const tenantId = new UUID();

// Helper to create mock user attributes
function createUserAttributes(overrides: Partial<User['attributes']> = {}): User['attributes'] {
  return {
    authId: authId,
    tenantId: tenantId,
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    mfaName: null,
    mfaEnabled: false,
    isSystemApplicationUser: false,
    isActive: true,
    ...overrides,
  };
}

// Helper to create AddUserRequest with createdBy
function createAddUserRequest(overrides: Partial<User['attributes']> = {}): AddUserRequest {
  return {
    ...createUserAttributes(overrides),
    createdBy: systemUserId,
  };
}

describe('PgUserRepo', async () => {
  let db: Kysely<IntterraCommercialDB>;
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
    db = new Kysely<IntterraCommercialDB>({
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
      })
      .execute();
  });

  describe('add', () => {
    it('should add a new user', async () => {
      const userAttrs = createAddUserRequest();
      const user = await userRepo.add(userAttrs);

      expect(user).toBeInstanceOf(User);
      expect(user.attributes.email).toBe(userAttrs.email);
      expect(user.attributes.username).toBe(userAttrs.username);
      expect(user.attributes.authId).toStrictEqual(userAttrs.authId);
      expect(user.attributes.firstName).toBe(userAttrs.firstName);
      expect(user.attributes.lastName).toBe(userAttrs.lastName);
      expect(user.attributes.isActive).toBe(true);
      expect(user.id).toBeInstanceOf(UUID);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
    });

    it('should set default values for optional fields', async () => {
      const minimalUserAttrs: AddUserRequest = {
        authId: new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
        tenantId: tenantId,
        email: 'minimal@example.com',
        username: 'minimal',
        firstName: 'Minimal',
        middleName: null,
        lastName: 'User',
        mfaName: null,
        mfaEnabled: false,
        isSystemApplicationUser: false,
        isActive: true,
        createdBy: systemUserId
      };

      const user = await userRepo.add(minimalUserAttrs);

      expect(user.attributes.mfaEnabled).toBe(false);
      expect(user.attributes.isSystemApplicationUser).toBe(false);
      expect(user.attributes.isActive).toBe(true);
      expect(user.attributes.firstName).toBe('Minimal');
      expect(user.attributes.middleName).toBeNull();
      expect(user.attributes.lastName).toBe('User');
      expect(user.attributes.mfaName).toBeNull();
    });

    it('should throw error when adding user with duplicate email', async () => {
      const userAttrs = createAddUserRequest();
      await userRepo.add(userAttrs);

      await expect(userRepo.add(userAttrs))
        .rejects.toThrow();
    });


  });

  describe('getById', () => {
    it('should get user by id', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getById(addedUser.id);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.email).toBe(userAttrs.email);
    });

    it('should return null when getting non-existent user', async () => {
      const nonExistentId = new UUID();
      const user = await userRepo.getById(nonExistentId);
      expect(user).toBeNull();
    });
  });

  describe('getByEmail', () => {
    it('should get user by email', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByEmail(userAttrs.email);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.email).toBe(userAttrs.email);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent email', async () => {
      const user = await userRepo.getByEmail('nonexistent@example.com');
      expect(user).toBeNull();
    });
  });

  describe('getByAuthId', () => {
    it('should get user by auth ID', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByAuthId(userAttrs.authId);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.authId).toStrictEqual(userAttrs.authId);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });


  });

  describe('getByUsername', () => {
    it('should get user by username', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByUsername(userAttrs.username);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.username).toBe(userAttrs.username);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent username', async () => {
      const user = await userRepo.getByUsername('nonexistent-username');
      expect(user).toBeNull();
    });
  });

  describe('update', () => {
    it('should update a user', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com'
      };

      const updatedUser = await userRepo.update(addedUser.id, updates);

      expect(updatedUser.attributes.firstName).toBe(updates.firstName);
      expect(updatedUser.attributes.lastName).toBe(updates.lastName);
      expect(updatedUser.attributes.email).toBe(updates.email);
      expect(updatedUser.id.attributes.value).toBe(addedUser.id.attributes.value);

      // Verify the update persisted
      const retrievedUser = await userRepo.getById(addedUser.id);
      expect(retrievedUser?.attributes.email).toBe(updates.email);
    });

    it('should update MFA settings', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        mfaEnabled: true,
        mfaName: 'google-authenticator'
      };

      const updatedUser = await userRepo.update(addedUser.id, updates);

      expect(updatedUser.attributes.mfaEnabled).toBe(true);
      expect(updatedUser.attributes.mfaName).toBe('google-authenticator');

      // Verify the update persisted
      const retrievedUser = await userRepo.getById(addedUser.id);
      expect(retrievedUser?.attributes.mfaEnabled).toBe(true);
      expect(retrievedUser?.attributes.mfaName).toBe('google-authenticator');
    });

    it('should update system application user status', async () => {
      const userAttrs = createAddUserRequest();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        isSystemApplicationUser: true
      };

      const updatedUser = await userRepo.update(addedUser.id, updates);
      expect(updatedUser.attributes.isSystemApplicationUser).toBe(true);
    });

    it('should throw error when updating non-existent user', async () => {
      const nonExistentId = new UUID();
      await expect(userRepo.update(nonExistentId, { email: 'new@example.com' }))
        .rejects.toThrow(NotFoundError);
    });
  });
});