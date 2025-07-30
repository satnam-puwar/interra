import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IntterraCommercialDB } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { User } from '@domain/entities/user';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { CommonError } from '@intterra/errors';
import { CamelCasePlugin } from 'kysely';



// Helper to create mock user attributes
function createUserAttributes(overrides: Partial<User['attributes']> = {}): User['attributes'] {
  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  return {
    authId: systemUserId,
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    mfaName: null,
    mfaEnable: false,
    isSystemApplicationUser: false,
    isActive: true,
    createdBy: systemUserId,
    ...overrides,
  };
}

describe('PgUserRepo', async () => {
  let db: Kysely<IntterraCommercialDB>;
  let userRepo: PgUserRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;
  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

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
        authId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        email: 'minimal@example.com',
        username: 'minimal',
        firstName: null,
        middleName: null,
        lastName: null,
        mfaName: null,
        mfaEnable: false,
        isSystemApplicationUser: false,
        isActive: true,
        createdBy: systemUserId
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


  });

  describe('getById', () => {
    it('should get user by id', async () => {
      const userAttrs = createUserAttributes();
      const addedUser = await userRepo.add(userAttrs);
      const foundUser = await userRepo.getById(addedUser.id.attributes.value);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.email).toBe(userAttrs.email);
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

  // describe('userRoleAssign', () => {
  //   it('should assign a role to a user', async () => {
  //     const userAttrs = createUserAttributes();
  //     const addedUser = await userRepo.add(userAttrs);

  //     // Create tenant
  //     const tenantId = new UUID().attributes.value;
  //     await db.insertInto('tenant')
  //       .values({
  //         id: tenantId,
  //         tenantName: 'Test Tenant',
  //         isActive: true,
  //         createdBy: systemUserId,
  //         createdAt: new Date(),
  //         updatedAt: new Date()
  //       })
  //       .execute();

  //     // Create role
  //     const roleId = new UUID().attributes.value;
  //     await db.insertInto('role')
  //       .values({
  //         id: roleId,
  //         roleName: 'Test Role',
  //         createdBy: systemUserId,
  //         createdAt: new Date(),
  //         updatedAt: new Date()
  //       })
  //       .execute();

  //     await expect(userRepo.userRoleAssign(
  //       addedUser.id,
  //       new UUID(tenantId),
  //       roleId,
  //       systemUserId
  //     )).resolves.not.toThrow();
  //   });
  // });

  // describe('userTenantAssign', () => {
  //   it('should assign a tenant to a user', async () => {
  //     const userAttrs = createUserAttributes();
  //     const addedUser = await userRepo.add(userAttrs);
      
  //     // Create a tenant first
  //     const tenantId = new UUID().attributes.value;
  //     await db.insertInto('tenant')
  //       .values({
  //         id: tenantId,
  //         tenantName: 'Test Tenant',
  //         isActive: true,
  //         createdBy: systemUserId,
  //         createdAt: new Date(),
  //         updatedAt: new Date()
  //       })
  //       .execute();

  //     await expect(userRepo.userTenantAssign(
  //       addedUser.id,
  //       new UUID(tenantId),
  //       systemUserId
  //     )).resolves.not.toThrow();
  //   });

  //   it('should verify tenant assignment in database', async () => {
  //     const userAttrs = createUserAttributes();
  //     const addedUser = await userRepo.add(userAttrs);
      
  //     // Create a tenant first
  //     const tenantId = new UUID();
  //     await db.insertInto('tenant')
  //       .values({
  //         id: tenantId.attributes.value,
  //         tenantName: 'Test Tenant',
  //         isActive: true,
  //         createdBy: systemUserId,
  //         createdAt: new Date(),
  //         updatedAt: new Date()
  //       })
  //       .execute();

  //     await userRepo.userTenantAssign(
  //       addedUser.id,
  //       tenantId,
  //       'f47ac10b-58cc-4372-a567-0e02b2c3d479'
  //     );

  //     // Query the user_tenant_mapping table directly
  //     const tenantMapping = await db
  //       .selectFrom('user_tenant_mapping')
  //       .selectAll()
  //       .where('userId', '=', addedUser.id.attributes.value)
  //       .where('tenantId', '=', tenantId.attributes.value)
  //       .executeTakeFirst();

  //     expect(tenantMapping).not.toBeNull();
  //     expect(tenantMapping?.is_primary_tenant).toBe(true);
  //     expect(tenantMapping?.createdBy).toBe(systemUserId);
  //   });

  //   it('should throw error when assigning tenant to non-existent user', async () => {
  //     const nonExistentId = new UUID();
      
  //     // Create a tenant first
  //     const tenantId = new UUID();
  //     await db.insertInto('tenant')
  //       .values({
  //         id: tenantId.attributes.value,
  //         tenantName: 'Test Tenant',
  //         isActive: true,
  //         createdBy: systemUserId,
  //         createdAt: new Date(),
  //         updatedAt: new Date()
  //       })
  //       .execute();

  //     await expect(userRepo.userTenantAssign(
  //       nonExistentId,
  //       tenantId,
  //       'f47ac10b-58cc-4372-a567-0e02b2c3d479'
  //     )).rejects.toThrow();
  //   });

  //   it('should throw error when user ID is invalid', async () => {
  //     const tenantId = new UUID();
  //     const invalidId = new UUID('');

  //     await expect(userRepo.userTenantAssign(
  //       invalidId,
  //       tenantId,
  //       'f47ac10b-58cc-4372-a567-0e02b2c3d479'
  //     )).rejects.toThrow(CommonError);
  //   });
  // });
});