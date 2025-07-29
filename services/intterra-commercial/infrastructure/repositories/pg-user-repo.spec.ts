import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IntterraCommercialDB } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities/user';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { CommonError } from '@intterra/errors';

// Helper to create mock user attributes
function createUserAttributes(overrides: Partial<User['attributes']> = {}): User['attributes'] {
  return {
    authId: 'auth123',
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    mfaName: null,
    mfaEnable: false,
    isSystemApplicationUser: false,
    isActive: true,
    createdBy: 'system',
    ...overrides,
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
    });
    userRepo = new PgUserRepo(db);
  });

  describe('add', () => {
    it('should add a new user', async () => {
      const userAttrs = createUserAttributes();
      const user = await userRepo.add(userAttrs);

      expect(user).toBeInstanceOf(User);
      expect(user.email).toBe(userAttrs.email);
      expect(user.username).toBe(userAttrs.username);
      expect(user.authId).toBe(userAttrs.authId);
      expect(user.firstName).toBe(userAttrs.firstName);
      expect(user.lastName).toBe(userAttrs.lastName);
      expect(user.isActive).toBe(true);
      expect(user.id).toBeInstanceOf(UUID);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
    });

    it('should set default values for optional fields', async () => {
      const minimalUserAttrs = {
        authId: 'auth123',
        email: 'minimal@example.com',
        username: 'minimal',
        firstName: null,
        middleName: null,
        lastName: null,
        mfaName: null,
        mfaEnable: false,
        isSystemApplicationUser: false,
        isActive: true,
        createdBy: 'system'
      };

      const user = await userRepo.add(minimalUserAttrs);

      expect(user.mfaEnable).toBe(false);
      expect(user.isSystemApplicationUser).toBe(false);
      expect(user.isActive).toBe(true);
      expect(user.firstName).toBeNull();
      expect(user.middleName).toBeNull();
      expect(user.lastName).toBeNull();
      expect(user.mfaName).toBeNull();
    });

    it('should throw error when adding user with duplicate email', async () => {
      const userAttrs = createUserAttributes();
      await userRepo.add(userAttrs);

      await expect(userRepo.add(userAttrs))
        .rejects.toThrow();
    });

    it('should throw error when adding user with duplicate username', async () => {
      const firstUser = createUserAttributes();
      await userRepo.add(firstUser);

      const secondUser = createUserAttributes({
        email: 'different@example.com',
        authId: 'different-auth'
      });

      await expect(userRepo.add(secondUser))
        .rejects.toThrow();
    });
  });

  describe('getById', () => {
    it('should get user by id', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getById(addedUser.id.attributes.value);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(userAttrs.email);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting non-existent user', async () => {
      const nonExistentId = new UUID().attributes.value;
      const user = await userRepo.getById(nonExistentId);
      expect(user).toBeNull();
    });
  });

  describe('getByEmail', () => {
    it('should get user by email', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByEmail(userAttrs.email);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(userAttrs.email);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent email', async () => {
      const user = await userRepo.getByEmail('nonexistent@example.com');
      expect(user).toBeNull();
    });
  });

  describe('getByAuthId', () => {
    it('should get user by auth ID', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByAuthId(userAttrs.authId);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.authId).toBe(userAttrs.authId);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent auth ID', async () => {
      const user = await userRepo.getByAuthId('nonexistent-auth-id');
      expect(user).toBeNull();
    });
  });

  describe('getByUserName', () => {
    it('should get user by username', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getByUserName(userAttrs.username);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.username).toBe(userAttrs.username);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent username', async () => {
      const user = await userRepo.getByUserName('nonexistent-username');
      expect(user).toBeNull();
    });
  });

  describe('updateById', () => {
    it('should update a user', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com'
      };

      const updatedUser = await userRepo.updateById(addedUser.id.attributes.value, updates);

      expect(updatedUser.firstName).toBe(updates.firstName);
      expect(updatedUser.lastName).toBe(updates.lastName);
      expect(updatedUser.email).toBe(updates.email);
      expect(updatedUser.id.attributes.value).toBe(addedUser.id.attributes.value);

      // Verify the update persisted
      const retrievedUser = await userRepo.getById(addedUser.id.attributes.value);
      expect(retrievedUser?.email).toBe(updates.email);
    });

    it('should update MFA settings', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        mfaEnable: true,
        mfaName: 'google-authenticator'
      };

      const updatedUser = await userRepo.updateById(addedUser.id.attributes.value, updates);

      expect(updatedUser.mfaEnable).toBe(true);
      expect(updatedUser.mfaName).toBe('google-authenticator');

      // Verify the update persisted
      const retrievedUser = await userRepo.getById(addedUser.id.attributes.value);
      expect(retrievedUser?.mfaEnable).toBe(true);
      expect(retrievedUser?.mfaName).toBe('google-authenticator');
    });

    it('should update system application user status', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);

      const updates = {
        isSystemApplicationUser: true
      };

      const updatedUser = await userRepo.updateById(addedUser.id.attributes.value, updates);
      expect(updatedUser.isSystemApplicationUser).toBe(true);
    });

    it('should throw error when updating non-existent user', async () => {
      const nonExistentId = new UUID().attributes.value;
      await expect(userRepo.updateById(nonExistentId, { email: 'new@example.com' }))
        .rejects.toThrow(CommonError);
    });
  });

  describe('userRoleAssign', () => {
    it('should assign a role to a user', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const tenantId = new UUID();
      const roleId = new UUID().attributes.value;

      await expect(userRepo.userRoleAssign(
        addedUser.id,
        tenantId,
        roleId,
        'system'
      )).resolves.not.toThrow();
    });

    it('should verify role assignment in database', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const tenantId = new UUID();
      const roleId = new UUID().attributes.value;

      await userRepo.userRoleAssign(
        addedUser.id,
        tenantId,
        roleId,
        'system'
      );

      // Query the user_role_tenant_mapping table directly
      const roleMapping = await db
        .selectFrom('user_role_tenant_mapping')
        .selectAll()
        .where('userId', '=', addedUser.id.attributes.value)
        .where('roleId', '=', roleId)
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();

      expect(roleMapping).not.toBeNull();
      expect(roleMapping?.isActive).toBe(true);
      expect(roleMapping?.createdBy).toBe('system');
    });

    it('should throw error when assigning role to non-existent user', async () => {
      const nonExistentId = new UUID();
      const tenantId = new UUID();
      const roleId = new UUID().attributes.value;

      await expect(userRepo.userRoleAssign(
        nonExistentId,
        tenantId,
        roleId,
        'system'
      )).rejects.toThrow();
    });
  });

  describe('userTenantAssign', () => {
    it('should assign a tenant to a user', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const tenantId = new UUID();

      await expect(userRepo.userTenantAssign(
        addedUser.id,
        tenantId,
        'system'
      )).resolves.not.toThrow();
    });

    it('should verify tenant assignment in database', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const tenantId = new UUID();

      await userRepo.userTenantAssign(
        addedUser.id,
        tenantId,
        'system'
      );

      // Query the user_tenant_mapping table directly
      const tenantMapping = await db
        .selectFrom('user_tenant_mapping')
        .selectAll()
        .where('userId', '=', addedUser.id.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();

      expect(tenantMapping).not.toBeNull();
      expect(tenantMapping?.is_primary_tenant).toBe(true);
      expect(tenantMapping?.createdBy).toBe('system');
    });

    it('should throw error when assigning tenant to non-existent user', async () => {
      const nonExistentId = new UUID();
      const tenantId = new UUID();

      await expect(userRepo.userTenantAssign(
        nonExistentId,
        tenantId,
        'system'
      )).rejects.toThrow();
    });

    it('should throw error when user ID is invalid', async () => {
      const tenantId = new UUID();
      const invalidId = new UUID('');

      await expect(userRepo.userTenantAssign(
        invalidId,
        tenantId,
        'system'
      )).rejects.toThrow(CommonError);
    });
  });
});