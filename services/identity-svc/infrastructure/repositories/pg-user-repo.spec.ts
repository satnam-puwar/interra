import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { RoleAttributes } from '@domain/entities';
import { Role, Group } from '@domain/entities';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { CamelCasePlugin } from 'kysely';
import type { UserListQuery } from '@domain/interfaces/user-service';

const systemUserId = new UUID();
const authId = new UUID();
const tenantId = new UUID();
const moduleId = new UUID();

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const baseAttributes = {
    authId: authId,
    tenantId: tenantId,
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    phoneNumber: '+1234567890',
    isActive: true,
    ...overrides,
  };

  // Remove phoneNumber if it's undefined to comply with exactOptionalPropertyTypes
  const createAttributes: any = { ...baseAttributes };
  if (createAttributes.phoneNumber === undefined) {
    delete createAttributes.phoneNumber;
  }

  return User.create(createAttributes, [], systemUserId, systemUserId);
}

function createMockRole(overrides: Partial<RoleAttributes> = {}): Role {
  return Role.create(
    {
      // keeps invariants intact
      name: 'Test Role',
      moduleId,
      isActive: true,
      ...overrides,
    },
    systemUserId,
    systemUserId,
  );
}

function createMockGroup(overrides = {}): Group {
  return Group.create(
    {
      name: 'Test Group',
      description: 'Test Group Description',
      tenantId,
      isActive: true,
      ...overrides,
    },
    systemUserId,
    systemUserId,
  );
}

describe('PgUserRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let userRepo: PgUserRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  afterAll(async () => {
    await pgContainer?.stop();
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
      plugins: [new CamelCasePlugin()],
    });
    userRepo = new PgUserRepo(db);

    // Setup test data
    await setupTestData();
  });

  async function setupTestData(): Promise<void> {
    // Create tenant
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Create module
    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Test Module',
        description: 'Test Module Description',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Create tenant-module relationship
    await db
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: tenantId.attributes.value,
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();
  }

  describe('save', () => {
    it('should save a new user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      expect(savedUser).toBeInstanceOf(User);
      expect(savedUser.attributes.email).toBe(user.attributes.email);
      expect(savedUser.attributes.username).toBe(user.attributes.username);
      expect(savedUser.attributes.authId.attributes.value).toBe(user.attributes.authId.attributes.value);
      expect(savedUser.attributes.firstName).toBe(user.attributes.firstName);
      expect(savedUser.attributes.lastName).toBe(user.attributes.lastName);
      expect(savedUser.attributes.isActive).toBe(true);
      expect(savedUser.id).toBeInstanceOf(UUID);
      expect(savedUser.createdAt).toBeInstanceOf(Date);
      expect(savedUser.updatedAt).toBeInstanceOf(Date);
    });

    it('should initialize default notification preferences for new user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const global = await db
        .selectFrom('identity.user_notification_global_prefs')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();

      expect(global).toBeDefined();
      expect(global?.emailEnabled).toBe(true);
      expect(global?.smsEnabled).toBe(false);
      expect(global?.inAppEnabled).toBe(false);

      const activeCategoryCount = await db
        .selectFrom('identity.notification_categories')
        .select(({ fn }) => [fn.countAll().as('cnt')])
        .where('isActive', '=', true)
        .executeTakeFirst();

      const userCatPrefs = await db
        .selectFrom('identity.user_notification_category_prefs')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .execute();

      expect(Number(activeCategoryCount?.cnt ?? 0)).toBeGreaterThan(0);
      expect(userCatPrefs).toHaveLength(Number(activeCategoryCount?.cnt ?? 0));
      for (const pref of userCatPrefs) {
        expect(pref.emailOverride).toBe(false);
        expect(pref.smsOverride).toBe(false);
        expect(pref.inAppOverride).toBe(false);
      }
    });

    it('should be idempotent when saving user again for notification prefs', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      const countBefore = await db
        .selectFrom('identity.user_notification_category_prefs')
        .select(({ fn }) => [fn.countAll().as('cnt')])
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();

      await userRepo.save(savedUser);

      const countAfter = await db
        .selectFrom('identity.user_notification_category_prefs')
        .select(({ fn }) => [fn.countAll().as('cnt')])
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();

      expect(Number(countAfter?.cnt ?? 0)).toBe(Number(countBefore?.cnt ?? 0));

      const globalRows = await db
        .selectFrom('identity.user_notification_global_prefs')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .execute();
      expect(globalRows).toHaveLength(1);
    });

    it('should backfill missing category prefs and not alter existing overrides', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      const existingPrefs = await db
        .selectFrom('identity.user_notification_category_prefs')
        .select(['categoryId'])
        .where('userId', '=', savedUser.id.attributes.value)
        .limit(2)
        .execute();
      expect(existingPrefs.length).toBeGreaterThanOrEqual(2);

      const keepCategoryId = existingPrefs[0].categoryId;
      const deleteCategoryId = existingPrefs[1].categoryId;

      await db
        .updateTable('identity.user_notification_category_prefs')
        .set({ emailOverride: true, smsOverride: true, inAppOverride: true })
        .where('userId', '=', savedUser.id.attributes.value)
        .where('categoryId', '=', keepCategoryId)
        .execute();

      await db
        .deleteFrom('identity.user_notification_category_prefs')
        .where('userId', '=', savedUser.id.attributes.value)
        .where('categoryId', '=', deleteCategoryId)
        .execute();

      await userRepo.save(savedUser);

      const kept = await db
        .selectFrom('identity.user_notification_category_prefs')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .where('categoryId', '=', keepCategoryId)
        .executeTakeFirst();
      expect(kept?.emailOverride).toBe(true);
      expect(kept?.smsOverride).toBe(true);
      expect(kept?.inAppOverride).toBe(true);

      const recreated = await db
        .selectFrom('identity.user_notification_category_prefs')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .where('categoryId', '=', deleteCategoryId)
        .executeTakeFirst();
      expect(recreated).toBeDefined();
      expect(recreated?.emailOverride).toBe(false);
      expect(recreated?.smsOverride).toBe(false);
      expect(recreated?.inAppOverride).toBe(false);

      const activeCategoryCount = await db
        .selectFrom('identity.notification_categories')
        .select(({ fn }) => [fn.countAll().as('cnt')])
        .where('isActive', '=', true)
        .executeTakeFirst();
      const userPrefsCount = await db
        .selectFrom('identity.user_notification_category_prefs')
        .select(({ fn }) => [fn.countAll().as('cnt')])
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();
      expect(Number(userPrefsCount?.cnt ?? 0)).toBe(Number(activeCategoryCount?.cnt ?? 0));
    });

    it('should save a new user with middle name', async () => {
      const user = createMockUser({ middleName: 'William' });
      const savedUser = await userRepo.save(user);

      expect(savedUser.attributes.middleName).toBe('William');
    });

    it('should save a new user with roles', async () => {
      const role1 = createMockRole({ name: 'Admin' });
      const role2 = createMockRole({ name: 'User' });

      // Insert roles into database first
      await db
        .insertInto('identity.roles')
        .values([
          {
            id: role1.id.attributes.value,
            name: role1.attributes.name,
            description: role1.attributes.description,
            moduleId: role1.attributes.moduleId.attributes.value,
            isActive: role1.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: role2.id.attributes.value,
            name: role2.attributes.name,
            description: role2.attributes.description,
            moduleId: role2.attributes.moduleId.attributes.value,
            isActive: role2.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const user = createMockUser();
      user.assignRoles([role1, role2]);

      const savedUser = await userRepo.save(user);
      expect(savedUser.roles).toHaveLength(2);
      expect(savedUser.roles.map(r => r.attributes.name)).toContain('Admin');
      expect(savedUser.roles.map(r => r.attributes.name)).toContain('User');
    });

    it('assignRolesToUser and assignGroupsToUser persist mappings via repo methods', async () => {
      // create role and group records
      const role = createMockRole({ name: 'DirectAssignRole' });
      const group = createMockGroup({ name: 'DirectAssignGroup' });

      await db
        .insertInto('identity.roles')
        .values({
          id: role.id.attributes.value,
          name: role.attributes.name,
          description: role.attributes.description,
          moduleId: role.attributes.moduleId.attributes.value,
          isActive: role.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await db
        .insertInto('identity.groups')
        .values({
          id: group.id.attributes.value,
          name: group.attributes.name,
          description: group.attributes.description,
          tenantId: group.attributes.tenantId.attributes.value,
          isActive: group.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const user = createMockUser();
      const saved = await userRepo.save(user);

      // call repo methods to assign
      await userRepo.assignRolesToUser(saved.id, [role.id]);
      await userRepo.assignGroupsToUser(saved.id, [group.id]);

      const userRoles = await db
        .selectFrom('identity.user_roles')
        .where('userId', '=', saved.id.attributes.value)
        .selectAll()
        .execute();

      expect(userRoles.some(r => r.roleId === role.id.attributes.value)).toBe(true);
      expect(userRoles.some(r => r.isActive)).toBe(true);

      const userGroups = await db
        .selectFrom('identity.users_groups')
        .where('userId', '=', saved.id.attributes.value)
        .selectAll()
        .execute();

      expect(userGroups.some(g => g.groupId === group.id.attributes.value)).toBe(true);
      expect(userGroups.some(g => g.isActive)).toBe(true);
    });

    it('assignRolesToUser and assignGroupsToUser no-op on empty arrays', async () => {
      const user = createMockUser();
      const saved = await userRepo.save(user);

      // Ensure no error and no rows created
      await expect(userRepo.assignRolesToUser(saved.id, [])).resolves.toBeUndefined();
      await expect(userRepo.assignGroupsToUser(saved.id, [])).resolves.toBeUndefined();

      const userRoles = await db
        .selectFrom('identity.user_roles')
        .where('userId', '=', saved.id.attributes.value)
        .selectAll()
        .execute();
      expect(userRoles).toHaveLength(0);

      const userGroups = await db
        .selectFrom('identity.users_groups')
        .where('userId', '=', saved.id.attributes.value)
        .selectAll()
        .execute();
      expect(userGroups).toHaveLength(0);
    });

    it('should throw error when adding user with duplicate email', async () => {
      const user1 = createMockUser();
      await userRepo.save(user1);

      const user2 = createMockUser({
        authId: new UUID(),
        username: 'duplicateUser',
        email: user1.attributes.email,
      });

      await expect(userRepo.save(user2)).rejects.toThrow();
    });

    it('should throw error when adding user with duplicate username', async () => {
      const user1 = createMockUser();
      await userRepo.save(user1);

      const user2 = createMockUser({
        authId: new UUID(),
        email: 'different@example.com',
        username: user1.attributes.username,
      });

      await expect(userRepo.save(user2)).rejects.toThrow();
    });

    it('should allow creating user with same email as deleted user', async () => {
      const user1 = createMockUser({ email: 'test@example.com' });
      const savedUser1 = await userRepo.save(user1);

      // Mark first user as deleted
      savedUser1.delete(systemUserId);
      await userRepo.save(savedUser1);

      // Should be able to create new user with same email
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'test@example.com',
        username: 'differentusername',
      });

      const savedUser2 = await userRepo.save(user2);
      expect(savedUser2.attributes.email).toBe('test@example.com');
      expect(savedUser2.isDeleted).toBe(false);
    });

    it('should allow creating user with same username as deleted user', async () => {
      const user1 = createMockUser({ username: 'testuser' });
      const savedUser1 = await userRepo.save(user1);

      // Mark first user as deleted
      savedUser1.delete(systemUserId);
      await userRepo.save(savedUser1);

      // Should be able to create new user with same username
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'different@example.com',
        username: 'testuser',
      });

      const savedUser2 = await userRepo.save(user2);
      expect(savedUser2.attributes.username).toBe('testuser');
      expect(savedUser2.isDeleted).toBe(false);
    });

    it('should update user with inactive status', async () => {
      const user = createMockUser();
      await userRepo.save(user);

      user.deactivate(systemUserId);
      const updatedUser = await userRepo.save(user);

      expect(updatedUser.attributes.isActive).toBe(false);
    });

    it('should update user roles when saving existing user', async () => {
      const role1 = createMockRole({ name: 'Role1' });
      const role2 = createMockRole({ name: 'Role2' });
      const role3 = createMockRole({ name: 'Role3' });

      // Insert roles into database
      await db
        .insertInto('identity.roles')
        .values(
          [role1, role2, role3].map(role => ({
            id: role.id.attributes.value,
            name: role.attributes.name,
            description: role.attributes.description,
            moduleId: role.attributes.moduleId.attributes.value,
            isActive: role.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })),
        )
        .execute();

      // Create user with initial roles
      const user = createMockUser();
      user.assignRoles([role1, role2]);
      await userRepo.save(user);

      // Update roles (remove role1, add role3)
      user.setRoles([role2, role3]);
      const updatedUser = await userRepo.save(user);

      expect(updatedUser.roles).toHaveLength(2);
      expect(updatedUser.roles.map(r => r.attributes.name)).toContain('Role2');
      expect(updatedUser.roles.map(r => r.attributes.name)).toContain('Role3');
      expect(updatedUser.roles.map(r => r.attributes.name)).not.toContain('Role1');
    });

    it('should save user with isDeleted field', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      expect(savedUser.isDeleted).toBe(false);

      // Mark user as deleted and save
      savedUser.delete(systemUserId);
      const deletedUser = await userRepo.save(savedUser);

      expect(deletedUser.isDeleted).toBe(true);
    });

    it('should save new user with isDeleted field set to false by default', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      // Verify the user was created with isDeleted = false
      expect(savedUser.isDeleted).toBe(false);

      // Verify in database by retrieving user again
      const retrievedUser = await userRepo.getById(savedUser.id);
      expect(retrievedUser?.isDeleted).toBe(false);
    });

    it('should save new user that is already marked as deleted', async () => {
      const user = createMockUser();
      // Mark user as deleted before saving
      user.delete(systemUserId);
      const savedUser = await userRepo.save(user);

      // Verify the user was created with isDeleted = true
      expect(savedUser.isDeleted).toBe(true);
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

    it('should return null when getting deleted user', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);

      // Mark user as deleted and save
      addedUser.delete(systemUserId);
      await userRepo.save(addedUser);

      // Should not return deleted user
      const foundUser = await userRepo.getById(addedUser.id);
      expect(foundUser).toBeNull();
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

    it('should return null when getting deleted user by email', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);

      // Mark user as deleted and save
      addedUser.delete(systemUserId);
      await userRepo.save(addedUser);

      // Should not return deleted user
      const foundUser = await userRepo.getByEmail(user.attributes.email);
      expect(foundUser).toBeNull();
    });
  });

  describe('getByAuthId', () => {
    it('should get user by auth ID', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);
      const foundUser = await userRepo.getByAuthId(user.attributes.authId);

      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.authId.attributes.value).toBe(user.attributes.authId.attributes.value);
      expect(foundUser?.id.attributes.value).toBe(addedUser.id.attributes.value);
    });

    it('should return null when getting by non-existent auth ID', async () => {
      const nonExistentAuthId = new UUID();
      const user = await userRepo.getByAuthId(nonExistentAuthId);
      expect(user).toBeNull();
    });

    it('should return null when getting deleted user by auth ID', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);

      // Mark user as deleted and save
      addedUser.delete(systemUserId);
      await userRepo.save(addedUser);

      // Should not return deleted user
      const foundUser = await userRepo.getByAuthId(user.attributes.authId);
      expect(foundUser).toBeNull();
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

    it('should be case-insensitive for username lookup', async () => {
      const user = createMockUser({ username: 'TestUser' });
      await userRepo.save(user);

      // Username is stored lowercase and lookup is case-insensitive
      const foundUser = await userRepo.getByUsername('testuser');
      expect(foundUser).not.toBeNull();
      expect(foundUser?.attributes.username).toBe('testuser');
    });

    it('should return null when getting deleted user by username', async () => {
      const user = createMockUser();
      const addedUser = await userRepo.save(user);

      // Mark user as deleted and save
      addedUser.delete(systemUserId);
      await userRepo.save(addedUser);

      // Should not return deleted user
      const foundUser = await userRepo.getByUsername(user.attributes.username);
      expect(foundUser).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete a user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      await userRepo.delete(savedUser.id);

      const deletedUser = await userRepo.getById(savedUser.id);
      expect(deletedUser).toBeNull();
    });

    it('should not throw error when deleting non-existent user', async () => {
      const nonExistentId = new UUID();

      await expect(userRepo.delete(nonExistentId)).resolves.not.toThrow();
    });

    it('should delete user roles when user is deleted', async () => {
      const role = createMockRole({
        name: 'DeleteTestRole',
      });

      await db
        .insertInto('identity.roles')
        .values({
          id: role.id.attributes.value,
          name: role.attributes.name,
          description: role.attributes.description,
          moduleId: role.attributes.moduleId.attributes.value,
          isActive: role.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const user = createMockUser();
      user.assignRoles([role]);
      const savedUser = await userRepo.save(user);

      // Verify role assignment exists
      const userRolesBefore = await db
        .selectFrom('identity.user_roles')
        .where('userId', '=', savedUser.id.attributes.value)
        .selectAll()
        .execute();
      expect(userRolesBefore).toHaveLength(1);

      await userRepo.delete(savedUser.id);

      // Verify user roles are also deleted
      const userRolesAfter = await db
        .selectFrom('identity.user_roles')
        .where('userId', '=', savedUser.id.attributes.value)
        .selectAll()
        .execute();
      expect(userRolesAfter).toHaveLength(0);
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle user with empty roles array', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      expect(savedUser.roles).toHaveLength(0);

      const retrievedUser = await userRepo.getById(savedUser.id);
      expect(retrievedUser?.roles).toHaveLength(0);
    });

    it('should handle user with special characters in name', async () => {
      const user = createMockUser({
        firstName: 'José',
        lastName: "O'Connor-Smith",
        middleName: 'María',
        phoneNumber: '+1-555-123-4567',
      });

      const savedUser = await userRepo.save(user);
      expect(savedUser.attributes.firstName).toBe('José');
      expect(savedUser.attributes.lastName).toBe("O'Connor-Smith");
      expect(savedUser.attributes.middleName).toBe('María');
      expect(savedUser.attributes.phoneNumber).toBe('+1-555-123-4567');
    });
  });

  describe('getUsers', () => {
    let testUsers: User[] = [];
    let testRoles: Role[] = [];
    let testGroups: Group[] = [];

    beforeEach(async () => {
      // Create test roles
      const adminRole = createMockRole({ name: 'Admin' });
      const userRole = createMockRole({ name: 'User' });
      const managerRole = createMockRole({ name: 'Manager' });
      testRoles = [adminRole, userRole, managerRole];

      // Insert roles into database
      await db
        .insertInto('identity.roles')
        .values(
          testRoles.map(role => ({
            id: role.id.attributes.value,
            name: role.attributes.name,
            description: role.attributes.description,
            moduleId: role.attributes.moduleId.attributes.value,
            isActive: role.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })),
        )
        .execute();

      // Create test groups
      const adminsGroup = createMockGroup({ name: 'Admins' });
      const usersGroup = createMockGroup({ name: 'Users' });
      testGroups = [adminsGroup, usersGroup];

      // Insert groups into database
      await db
        .insertInto('identity.groups')
        .values(
          testGroups.map(group => ({
            id: group.id.attributes.value,
            name: group.attributes.name,
            description: group.attributes.description,
            tenantId: group.attributes.tenantId.attributes.value,
            isActive: group.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })),
        )
        .execute();

      // Create test users with different attributes
      const activeUser = createMockUser({
        username: 'activeuser',
        firstName: 'Active',
        lastName: 'User',
        email: 'active@example.com',
        phoneNumber: '+1111111111',
        isActive: true,
      });

      const inactiveUser = createMockUser({
        authId: new UUID(),
        username: 'inactiveuser',
        firstName: 'Inactive',
        lastName: 'User',
        email: 'inactive@example.com',
        phoneNumber: '+2222222222',
        isActive: false,
      });

      const searchableUser = createMockUser({
        authId: new UUID(),
        username: 'searchable',
        firstName: 'John',
        lastName: 'Searchable',
        email: 'john.searchable@example.com',
        phoneNumber: '+3333333333',
        isActive: true,
      });

      testUsers = [activeUser, inactiveUser, searchableUser];

      // Save users and assign roles/groups
      for (let i = 0; i < testUsers.length; i++) {
        const user = testUsers[i];

        // Assign different roles to different users
        if (i === 0) {
          // activeUser gets Admin role
          user.assignRoles([testRoles[0]]); // Admin
          user.setGroups([testGroups[0]]); // Admins group
        } else if (i === 1) {
          // inactiveUser gets User role
          user.assignRoles([testRoles[1]]); // User
        } else if (i === 2) {
          // searchableUser gets Manager role
          user.assignRoles([testRoles[2]]); // Manager
          user.setGroups([testGroups[1]]); // Users group
        }

        testUsers[i] = await userRepo.save(user);
      }
    });

    it('should return user list with default pagination', async () => {
      const query: UserListQuery = { tenantId };
      const result = await userRepo.getUsers(query);

      expect(result).toBeDefined();
      expect(result.users).toHaveLength(3);
      expect(result.pagination).toEqual({
        total: 3,
        page: 1,
        limit: 20,
      });

      // Check that users are sorted by username (default)
      const usernames = result.users.map(u => u.username);
      expect(usernames).toEqual(['activeuser', 'inactiveuser', 'searchable']);
    });

    it('should handle pagination parameters', async () => {
      const query: UserListQuery = {
        tenantId,
        pagination: { page: 1, limit: 2 },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(2);
      expect(result.pagination).toEqual({
        total: 3,
        page: 1,
        limit: 2,
      });

      // Test second page
      const query2: UserListQuery = {
        tenantId,
        pagination: { page: 2, limit: 2 },
      };

      const result2 = await userRepo.getUsers(query2);

      expect(result2.users).toHaveLength(1);
      expect(result2.pagination).toEqual({
        total: 3,
        page: 2,
        limit: 2,
      });
    });

    it('should handle sorting by different fields', async () => {
      // Sort by firstName ascending
      const query1: UserListQuery = {
        tenantId,
        sort: { field: 'firstName', direction: 'asc' },
      };

      const result1 = await userRepo.getUsers(query1);
      const firstNames = result1.users.map(u => u.firstName);
      expect(firstNames).toEqual(['Active', 'Inactive', 'John']);

      // Sort by firstName descending
      const query2: UserListQuery = {
        tenantId,
        sort: { field: 'firstName', direction: 'desc' },
      };

      const result2 = await userRepo.getUsers(query2);
      const firstNamesDesc = result2.users.map(u => u.firstName);
      expect(firstNamesDesc).toEqual(['John', 'Inactive', 'Active']);

      // Sort by email
      const query3: UserListQuery = {
        tenantId,
        sort: { field: 'email', direction: 'asc' },
      };

      const result3 = await userRepo.getUsers(query3);
      const emails = result3.users.map(u => u.email);
      expect(emails).toEqual(['active@example.com', 'inactive@example.com', 'john.searchable@example.com']);
    });

    it('should filter by status', async () => {
      // Filter for active users only
      const activeQuery: UserListQuery = {
        tenantId,
        filters: { status: ['active'] },
      };

      const activeResult = await userRepo.getUsers(activeQuery);
      expect(activeResult.users).toHaveLength(2);
      expect(activeResult.users.every(u => u.isActive)).toBe(true);

      // Filter for inactive users
      const inactiveQuery: UserListQuery = {
        tenantId,
        filters: { status: ['disabled'] },
      };

      const inactiveResult = await userRepo.getUsers(inactiveQuery);
      expect(inactiveResult.users).toHaveLength(1);
      expect(inactiveResult.users[0].isActive).toBe(false);

      // Filter for both active and inactive
      const bothQuery: UserListQuery = {
        tenantId,
        filters: { status: ['active', 'disabled'] },
      };

      const bothResult = await userRepo.getUsers(bothQuery);
      expect(bothResult.users).toHaveLength(3);
    });

    it('should filter by role IDs', async () => {
      const adminRoleId = testRoles[0].id.attributes.value; // Admin role

      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: [adminRoleId] },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('activeuser');
      expect(result.users[0].roles.some(role => role.name === 'Admin')).toBe(true);
    });

    it('should filter by group IDs', async () => {
      const adminsGroupId = testGroups[0].id.attributes.value; // Admins group

      const query: UserListQuery = {
        tenantId,
        filters: { groupIds: [adminsGroupId] },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('activeuser');
      expect(result.users[0].groups.some(group => group.name === 'Admins')).toBe(true);
    });

    it('should filter by multiple role IDs', async () => {
      const adminRoleId = testRoles[0].id.attributes.value; // Admin
      const userRoleId = testRoles[1].id.attributes.value; // User

      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: [adminRoleId, userRoleId] },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(2);
      const usernames = result.users.map(u => u.username).sort();
      expect(usernames).toEqual(['activeuser', 'inactiveuser']);
    });

    it('should handle search functionality', async () => {
      // Search by first name
      const firstNameQuery: UserListQuery = {
        tenantId,
        filters: { search: 'John' },
      };

      const firstNameResult = await userRepo.getUsers(firstNameQuery);
      expect(firstNameResult.users).toHaveLength(1);
      expect(firstNameResult.users[0].firstName).toBe('John');

      // Search by username
      const usernameQuery: UserListQuery = {
        tenantId,
        filters: { search: 'active' },
      };

      const usernameResult = await userRepo.getUsers(usernameQuery);
      expect(usernameResult.users).toHaveLength(2); // activeuser and inactiveuser

      // Search by email
      const emailQuery: UserListQuery = {
        tenantId,
        filters: { search: 'searchable' },
      };

      const emailResult = await userRepo.getUsers(emailQuery);
      expect(emailResult.users).toHaveLength(1);
      expect(emailResult.users[0].email).toBe('john.searchable@example.com');

      // Search by full name
      const fullNameQuery: UserListQuery = {
        tenantId,
        filters: { search: 'John Searchable' },
      };

      const fullNameResult = await userRepo.getUsers(fullNameQuery);
      expect(fullNameResult.users).toHaveLength(1);
      expect(fullNameResult.users[0].firstName).toBe('John');
      expect(fullNameResult.users[0].lastName).toBe('Searchable');
    });

    it('should handle case-insensitive search', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: 'JOHN' }, // uppercase
      };

      const result = await userRepo.getUsers(query);
      expect(result.users).toHaveLength(1);
      expect(result.users[0].firstName).toBe('John');
    });

    it('should handle combined filters', async () => {
      const adminRoleId = testRoles[0].id.attributes.value;

      const query: UserListQuery = {
        tenantId,
        filters: {
          status: ['active'],
          roleIds: [adminRoleId],
          search: 'active',
        },
        sort: { field: 'username', direction: 'asc' },
        pagination: { page: 1, limit: 10 },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('activeuser');
      expect(result.users[0].isActive).toBe(true);
      expect(result.users[0].roles.some(role => role.name === 'Admin')).toBe(true);
    });

    it('should return empty list when no users match filters', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: 'nonexistent' },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(0);
      expect(result.pagination).toEqual({
        total: 0,
        page: 1,
        limit: 20,
      });
    });

    it('should return empty list for different tenant', async () => {
      const differentTenantId = new UUID();
      const query: UserListQuery = { tenantId: differentTenantId };
      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(0);
      expect(result.pagination.total).toBe(0);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
    });

    it('should include user roles with correct structure', async () => {
      const adminRoleId = testRoles[0].id.attributes.value; // Admin role

      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: [adminRoleId] }, // Filter by admin role instead
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      const [user] = result.users;

      expect(user.roles).toHaveLength(1);
      expect(user.roles[0]).toEqual({
        id: expect.any(String),
        name: 'Admin',
        description: null, // Role descriptions can be null
        source: 'direct',
      });
    });

    it('should include user groups with correct structure', async () => {
      const adminsGroupId = testGroups[0].id.attributes.value; // Admins group

      const query: UserListQuery = {
        tenantId,
        filters: { groupIds: [adminsGroupId] }, // Filter by admins group instead
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      const [user] = result.users;

      expect(user.groups).toHaveLength(1);
      expect(user.groups[0]).toEqual({
        id: expect.any(String),
        name: 'Admins',
        description: expect.any(String),
      });
    });

    it('should map user status correctly', async () => {
      const query: UserListQuery = {
        tenantId,
      };

      const result = await userRepo.getUsers(query);

      const activeUsers = result.users.filter(u => u.isActive);
      const inactiveUsers = result.users.filter(u => !u.isActive);

      expect(activeUsers.every(u => u.status === 'active')).toBe(true);
      expect(inactiveUsers.every(u => u.status === 'disabled')).toBe(true);
    });

    it('should handle zero results with correct pagination', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: 'nonexistentuser123' },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(0);
      expect(result.pagination).toEqual({
        total: 0,
        page: 1,
        limit: 20,
      });
    });

    it('should handle pagination edge cases', async () => {
      // Test requesting page beyond available data
      const query: UserListQuery = {
        tenantId,
        pagination: { page: 10, limit: 20 },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(0);
      expect(result.pagination.total).toBe(3);
      expect(result.pagination.page).toBe(10);
      expect(result.pagination.limit).toBe(20);
    });

    it('should exclude deleted users from results', async () => {
      // Mark one user as deleted
      const [userToDelete] = testUsers; // activeuser
      userToDelete.delete(systemUserId);
      await userRepo.save(userToDelete);

      const query: UserListQuery = {
        tenantId,
      };

      const result = await userRepo.getUsers(query);

      // Should only return 2 users now (excluding the deleted one)
      expect(result.users).toHaveLength(2);
      expect(result.pagination.total).toBe(2);

      // Should not include the deleted user
      const usernames = result.users.map(u => u.username);
      expect(usernames).not.toContain('activeuser');
      expect(usernames).toContain('inactiveuser');
      expect(usernames).toContain('searchable');
    });

    it('should filter users NOT in a specific group', async () => {
      const adminsGroupId = testGroups[0].id.attributes.value; // Admins group

      const query: UserListQuery = {
        tenantId,
        filters: { notInGroup: adminsGroupId },
      };

      const result = await userRepo.getUsers(query);

      // Should return users not in the Admins group (inactiveuser and searchable)
      expect(result.users).toHaveLength(2);
      const usernames = result.users.map(u => u.username).sort();
      expect(usernames).toEqual(['inactiveuser', 'searchable']);
      expect(result.users.every(u => !u.groups.some(g => g.id === adminsGroupId))).toBe(true);
    });

    it('should handle empty search text after trimming', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: '   ' }, // Just whitespace
      };

      const result = await userRepo.getUsers(query);

      // Should return all users when search is just whitespace
      expect(result.users).toHaveLength(3);
    });

    it('should handle null search text', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: null as any },
      };

      const result = await userRepo.getUsers(query);

      // Should return all users when search is null
      expect(result.users).toHaveLength(3);
    });

    it('should handle undefined search text', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: {}, // No search property at all
      };

      const result = await userRepo.getUsers(query);

      // Should return all users when search is undefined
      expect(result.users).toHaveLength(3);
    });

    it('should include phoneNumber when present', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { search: 'John' }, // Search by first name John - matches searchableUser
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      expect(result.users[0].phoneNumber).toBe('+3333333333'); // searchableUser's phone
    });

    it('should exclude phoneNumber when not present', async () => {
      const userWithoutPhone = createMockUser({
        authId: new UUID(),
        username: 'nophone',
        firstName: 'No',
        lastName: 'Phone',
        email: 'nophone@example.com',
        phoneNumber: undefined,
        isActive: true,
      });

      await userRepo.save(userWithoutPhone);

      const query: UserListQuery = {
        tenantId,
        filters: { search: 'nophone' },
      };

      const result = await userRepo.getUsers(query);

      expect(result.users).toHaveLength(1);
      expect(result.users[0].phoneNumber).toBeUndefined();
    });

    it('should handle status filter with suspended (mapped to disabled)', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { status: ['suspended'] },
      };

      const result = await userRepo.getUsers(query);

      // Suspended should map to isActive = false
      expect(result.users.length).toBeGreaterThanOrEqual(1);
      expect(result.users.every(u => !u.isActive)).toBe(true);
    });

    it('should handle empty status array', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { status: [] },
      };

      const result = await userRepo.getUsers(query);

      // Empty status array should return all users
      expect(result.users).toHaveLength(3);
    });

    it('should handle empty roleIds array', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { roleIds: [] },
      };

      const result = await userRepo.getUsers(query);

      // Empty roleIds array should return all users
      expect(result.users).toHaveLength(3);
    });

    it('should handle empty groupIds array', async () => {
      const query: UserListQuery = {
        tenantId,
        filters: { groupIds: [] },
      };

      const result = await userRepo.getUsers(query);

      // Empty groupIds array should return all users
      expect(result.users).toHaveLength(3);
    });

    it('should sort by all supported fields', async () => {
      // Test sorting by phoneNumber
      const phoneQuery: UserListQuery = {
        tenantId,
        sort: { field: 'phoneNumber', direction: 'asc' },
      };

      const phoneResult = await userRepo.getUsers(phoneQuery);
      expect(phoneResult.users).toHaveLength(3);

      // Test sorting by isActive
      const activeQuery: UserListQuery = {
        tenantId,
        sort: { field: 'isActive', direction: 'desc' },
      };

      const activeResult = await userRepo.getUsers(activeQuery);
      expect(activeResult.users[0].isActive).toBe(true);

      // Test sorting by createdAt
      const createdQuery: UserListQuery = {
        tenantId,
        sort: { field: 'createdAt', direction: 'asc' },
      };

      const createdResult = await userRepo.getUsers(createdQuery);
      expect(createdResult.users).toHaveLength(3);

      // Test sorting by updatedAt
      const updatedQuery: UserListQuery = {
        tenantId,
        sort: { field: 'updatedAt', direction: 'desc' },
      };

      const updatedResult = await userRepo.getUsers(updatedQuery);
      expect(updatedResult.users).toHaveLength(3);

      // Test sorting by lastName
      const lastNameQuery: UserListQuery = {
        tenantId,
        sort: { field: 'lastName', direction: 'asc' },
      };

      const lastNameResult = await userRepo.getUsers(lastNameQuery);
      expect(lastNameResult.users).toHaveLength(3);
    });
  });

  describe('getByEmails', () => {
    it('should return users matching the provided emails', async () => {
      const user1 = createMockUser({
        authId: new UUID(),
        email: 'user1@example.com',
        username: 'user1',
      });
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'user2@example.com',
        username: 'user2',
      });
      const user3 = createMockUser({
        authId: new UUID(),
        email: 'user3@example.com',
        username: 'user3',
      });

      await userRepo.save(user1);
      await userRepo.save(user2);
      await userRepo.save(user3);

      const emails = ['user1@example.com', 'user2@example.com'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(2);
      expect(result.users.map(u => u.email).sort()).toEqual(emails.sort());
    });

    it('should return empty array when no emails match', async () => {
      const user = createMockUser({
        email: 'existing@example.com',
        username: 'existing',
      });
      await userRepo.save(user);

      const emails = ['nonexistent1@example.com', 'nonexistent2@example.com'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(0);
    });

    it('should return empty array when emails array is empty', async () => {
      // With the new API `getUsers`, an empty emails filter is ignored and returns all users
      const result = await userRepo.getUsers({
        tenantId,
        filters: { emails: [] },
        pagination: { page: 1, limit: 100 },
      });

      expect(result.users).toHaveLength(0);
    });

    it('should only return users from the specified tenant', async () => {
      const otherTenantId = new UUID();

      // Create tenant for other users
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Other Tenant',
          contactEmail: 'other@example.com',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const user1 = createMockUser({
        authId: new UUID(),
        email: 'tenant1user@example.com',
        username: 'tenant1user',
        tenantId: tenantId,
      });

      const user2 = createMockUser({
        authId: new UUID(),
        email: 'tenant2user@example.com',
        username: 'tenant2user',
        tenantId: otherTenantId,
      });

      await userRepo.save(user1);
      await userRepo.save(user2);

      const emails = ['tenant1user@example.com', 'tenant2user@example.com'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].email).toBe('tenant1user@example.com');
    });

    it('should not return deleted users', async () => {
      const user1 = createMockUser({
        authId: new UUID(),
        email: 'active@example.com',
        username: 'activeuser1',
      });
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'deleted@example.com',
        username: 'deleteduser',
      });

      await userRepo.save(user1);
      await userRepo.save(user2);

      // Mark user2 as deleted
      user2.delete(systemUserId);
      await userRepo.save(user2);

      const emails = ['active@example.com', 'deleted@example.com'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].email).toBe('active@example.com');
    });

    it('should handle case-insensitive email matching', async () => {
      const user = createMockUser({
        email: 'user@example.com',
        username: 'testuser',
      });
      await userRepo.save(user);

      // Email is stored lowercase and lookup is case-insensitive
      const emails = ['USER@EXAMPLE.COM'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      // Should find the user despite case mismatch in query
      expect(result.users).toHaveLength(1);
      expect(result.users[0].email).toBe('user@example.com');
    });

    it('should return partial matches when some emails exist', async () => {
      const user1 = createMockUser({
        email: 'exists@example.com',
        username: 'existsuser',
      });
      await userRepo.save(user1);

      const emails = ['exists@example.com', 'notexists@example.com'];
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].email).toBe('exists@example.com');
    });

    it('should handle large batch of emails', async () => {
      // Create 50 users
      const users = Array.from({ length: 50 }, (_, i) =>
        createMockUser({
          authId: new UUID(),
          email: `user${i}@example.com`,
          username: `user${i}`,
        }),
      );

      for (const user of users) {
        await userRepo.save(user);
      }

      // Query for all 50 emails
      const emails = users.map(u => u.attributes.email);
      const result = await userRepo.getUsers({ tenantId, filters: { emails }, pagination: { page: 1, limit: 1000 } });

      expect(result.users).toHaveLength(50);
    });
  });

  describe('getByUsernames', () => {
    it('should return users matching the provided usernames', async () => {
      const user1 = createMockUser({
        authId: new UUID(),
        email: 'user1@example.com',
        username: 'username1',
      });
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'user2@example.com',
        username: 'username2',
      });
      const user3 = createMockUser({
        authId: new UUID(),
        email: 'user3@example.com',
        username: 'username3',
      });

      await userRepo.save(user1);
      await userRepo.save(user2);
      await userRepo.save(user3);

      const usernames = ['username1', 'username2'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(2);
      expect(result.users.map(u => u.username).sort()).toEqual(usernames.sort());
    });

    it('should return empty array when no usernames match', async () => {
      const user = createMockUser({
        email: 'existing@example.com',
        username: 'existinguser',
      });
      await userRepo.save(user);

      const usernames = ['nonexistent1', 'nonexistent2'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(0);
    });

    it('should return empty array when usernames array is empty', async () => {
      // Empty usernames filter is ignored by getUsers and will return all users
      const result = await userRepo.getUsers({
        tenantId,
        filters: { usernames: [] },
        pagination: { page: 1, limit: 100 },
      });

      expect(result.users).toHaveLength(0);
    });

    it('should only return users from the specified tenant', async () => {
      const otherTenantId = new UUID();

      // Create tenant for other users
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Other Tenant',
          contactEmail: 'other@example.com',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const user1 = createMockUser({
        authId: new UUID(),
        email: 'user1@example.com',
        username: 'tenant1username',
        tenantId: tenantId,
      });

      const user2 = createMockUser({
        authId: new UUID(),
        email: 'user2@example.com',
        username: 'tenant2username',
        tenantId: otherTenantId,
      });

      await userRepo.save(user1);
      await userRepo.save(user2);

      const usernames = ['tenant1username', 'tenant2username'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('tenant1username');
    });

    it('should not return deleted users', async () => {
      const user1 = createMockUser({
        authId: new UUID(),
        email: 'active@example.com',
        username: 'activeusername',
      });
      const user2 = createMockUser({
        authId: new UUID(),
        email: 'deleted@example.com',
        username: 'deletedusername',
      });

      await userRepo.save(user1);
      await userRepo.save(user2);

      // Mark user2 as deleted
      user2.delete(systemUserId);
      await userRepo.save(user2);

      const usernames = ['activeusername', 'deletedusername'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('activeusername');
    });

    it('should be case-insensitive for username matching', async () => {
      const user = createMockUser({
        email: 'user@example.com',
        username: 'testuser',
      });
      await userRepo.save(user);

      // Username is stored lowercase and lookup is case-insensitive
      const usernames = ['TESTUSER'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      // Should find the user despite case mismatch in query
      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('testuser');
    });

    it('should return partial matches when some usernames exist', async () => {
      const user1 = createMockUser({
        email: 'exists@example.com',
        username: 'existsusername',
      });
      await userRepo.save(user1);

      const usernames = ['existsusername', 'notexistsusername'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('existsusername');
    });

    it('should handle large batch of usernames', async () => {
      // Create 50 users
      const users = Array.from({ length: 50 }, (_, i) =>
        createMockUser({
          authId: new UUID(),
          email: `user${i}@example.com`,
          username: `batchuser${i}`,
        }),
      );

      for (const user of users) {
        await userRepo.save(user);
      }

      // Query for all 50 usernames
      const usernames = users.map(u => u.attributes.username);
      const result = await userRepo.getUsers({
        tenantId,
        filters: { usernames },
        pagination: { page: 1, limit: 1000 },
      });

      expect(result.users).toHaveLength(50);
    });

    it('should handle duplicate usernames in input array', async () => {
      const user = createMockUser({
        email: 'user@example.com',
        username: 'duplicatetest',
      });
      await userRepo.save(user);

      // Pass the same username multiple times
      const usernames = ['duplicatetest', 'duplicatetest', 'duplicatetest'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      // Should only return the user once, not three times
      expect(result.users).toHaveLength(1);
      expect(result.users[0].username).toBe('duplicatetest');
    });

    it('should reconstruct users without roles or groups', async () => {
      const user = createMockUser({
        email: 'noroles@example.com',
        username: 'norolesuser',
      });
      await userRepo.save(user);

      const usernames = ['norolesuser'];
      const result = await userRepo.getUsers({ tenantId, filters: { usernames }, pagination: { page: 1, limit: 100 } });

      expect(result.users).toHaveLength(1);
      expect(result.users[0].roles).toEqual([]);
      expect(result.users[0].groups).toEqual([]);
    });
  });

  describe('savePasswordResetRequest', () => {
    it('should log a successful password reset request', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      // Create an initiator user with a unique authId
      const initiator = createMockUser({
        authId: new UUID(),
        username: 'initiator1',
        email: 'initiator1@example.com',
      });
      const savedInitiator = await userRepo.save(initiator);

      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'success');

      // Verify the log entry was created
      const logEntry = await db
        .selectFrom('identity.password_reset_requests')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();

      expect(logEntry).toBeDefined();
      expect(logEntry?.userId).toBe(savedUser.id.attributes.value);
      expect(logEntry?.initiatedBy).toBe(savedInitiator.id.attributes.value);
      expect(logEntry?.status).toBe('success');
      expect(logEntry?.createdBy).toBe(savedInitiator.id.attributes.value);
      expect(logEntry?.updatedBy).toBe(savedInitiator.id.attributes.value);
      expect(logEntry?.createdAt).toBeInstanceOf(Date);
      expect(logEntry?.updatedAt).toBeInstanceOf(Date);
      expect(logEntry?.deletedAt).toBeNull();
    });

    it('should log a failed password reset request', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const initiator = createMockUser({
        authId: new UUID(),
        username: 'initiator2',
        email: 'initiator2@example.com',
      });
      const savedInitiator = await userRepo.save(initiator);

      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'failed');

      const logEntry = await db
        .selectFrom('identity.password_reset_requests')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .where('status', '=', 'failed')
        .executeTakeFirst();

      expect(logEntry).toBeDefined();
      expect(logEntry?.status).toBe('failed');
    });

    it('should log multiple password reset requests for the same user', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const initiator = createMockUser({
        authId: new UUID(),
        username: 'initiator3',
        email: 'initiator3@example.com',
      });
      const savedInitiator = await userRepo.save(initiator);

      // Log first request
      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'success');

      // Log second request
      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'failed');

      // Log third request
      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'success');

      // Verify all three entries exist
      const logEntries = await db
        .selectFrom('identity.password_reset_requests')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .orderBy('createdAt', 'asc')
        .execute();

      expect(logEntries).toHaveLength(3);
      expect(logEntries[0].status).toBe('success');
      expect(logEntries[1].status).toBe('failed');
      expect(logEntries[2].status).toBe('success');
    });

    it('should use different initiators for different requests', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const initiator1 = createMockUser({
        authId: new UUID(),
        username: 'initiator4a',
        email: 'initiator4a@example.com',
      });
      const savedInitiator1 = await userRepo.save(initiator1);
      const initiator2 = createMockUser({
        authId: new UUID(),
        username: 'initiator4b',
        email: 'initiator4b@example.com',
      });
      const savedInitiator2 = await userRepo.save(initiator2);

      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator1.id, 'success');
      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator2.id, 'success');

      const logEntries = await db
        .selectFrom('identity.password_reset_requests')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .orderBy('createdAt', 'asc')
        .execute();

      expect(logEntries).toHaveLength(2);
      expect(logEntries[0].initiatedBy).toBe(savedInitiator1.id.attributes.value);
      expect(logEntries[1].initiatedBy).toBe(savedInitiator2.id.attributes.value);
    });

    it('should set timestamps correctly', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const initiator = createMockUser({
        authId: new UUID(),
        username: 'initiator5',
        email: 'initiator5@example.com',
      });
      const savedInitiator = await userRepo.save(initiator);

      await userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'success');

      const logEntry = await db
        .selectFrom('identity.password_reset_requests')
        .selectAll()
        .where('userId', '=', savedUser.id.attributes.value)
        .executeTakeFirst();

      expect(logEntry).toBeDefined();
      expect(logEntry!.createdAt).toBeInstanceOf(Date);
      expect(logEntry!.updatedAt).toBeInstanceOf(Date);
      expect(logEntry!.createdAt).not.toBeNull();
      expect(logEntry!.updatedAt).not.toBeNull();
    });

    it('should not throw error even if audit logging fails', async () => {
      // This test verifies the method doesn't throw - testing error handling would require
      // mocking the database which we don't do in integration tests
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const initiator = createMockUser({
        authId: new UUID(),
        username: 'initiator6',
        email: 'initiator6@example.com',
      });
      const savedInitiator = await userRepo.save(initiator);

      // Should not throw
      await expect(
        userRepo.savePasswordResetRequest(savedUser.id, savedInitiator.id, 'success'),
      ).resolves.not.toThrow();
    });
  });

  // getFusionAuthTenantId removed from repository; tests moved to service layer
});

describe('additional repo helpers: getUsersByIds & extendAccountExpiry', () => {
  let db: Kysely<IdentityDatabase>;
  let userRepo: PgUserRepo;
  const snapshotPromise = setupDatabaseSnapshot();
  let snapshotRef: Awaited<ReturnType<typeof setupDatabaseSnapshot>> | null = null;

  beforeEach(async () => {
    const snapshot = await snapshotPromise;
    snapshotRef = snapshot;
    await snapshot.pgContainer.restoreSnapshot();
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    userRepo = new PgUserRepo(db);

    // Ensure base tenant/module records exist for these focused tests
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .onConflict(oc => oc.columns(['id']).doNothing())
      .execute();
  });

  afterEach(async () => {
    await db.destroy();
  });

  afterAll(async () => {
    if (snapshotRef) {
      await snapshotRef.pgContainer.stop();
      snapshotRef = null;
    }
  });

  it('getUsersByIds should return users for the specified tenant and ids', async () => {
    const u1 = createMockUser({
      email: 'a@example.com',
      username: `ua-${new UUID().attributes.value}`,
    });
    const u2 = createMockUser({
      authId: new UUID(),
      email: 'b@example.com',
      username: `ub-${new UUID().attributes.value}`,
    });

    const saved1 = await userRepo.save(u1);
    const saved2 = await userRepo.save(u2);

    const results = await userRepo.getUsersByIds([saved1.id, saved2.id], tenantId);

    expect(results).toHaveLength(2);
    const emails = results.map(r => r.attributes.email).sort();
    expect(emails).toEqual(['a@example.com', 'b@example.com']);
  });

  it('getUsersByIds should not return deleted users', async () => {
    const user = createMockUser({
      email: 'delete@example.com',
      username: `deleted-${new UUID().attributes.value}`,
    });
    const saved = await userRepo.save(user);

    // mark deleted and save
    saved.delete(systemUserId);
    await userRepo.save(saved);

    const results = await userRepo.getUsersByIds([saved.id], tenantId);
    expect(results).toHaveLength(0);
  });

  it('extendAccountExpiry should update accountExpiry and updatedBy for given users', async () => {
    const user = createMockUser({
      email: 'expiry@example.com',
      username: `expiry-${new UUID().attributes.value}`,
    });
    const saved = await userRepo.save(user);

    const newExpiry = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7); // 7 days from now

    // Update via entity and save because repo no longer exposes extendAccountExpiry
    saved.updateAccountExpiry(newExpiry, systemUserId);
    await userRepo.save(saved);

    const row = await db
      .selectFrom('identity.users')
      .select(['accountExpiry', 'updatedBy'])
      .where('id', '=', saved.id.attributes.value)
      .executeTakeFirst();

    // accountExpiry should be set and updatedBy should equal the system user
    expect(row).toBeDefined();
    // Kysely/pg maps timestamptz to Date
    expect(row?.accountExpiry).toBeInstanceOf(Date);
    expect(new Date(row!.accountExpiry!).toISOString()).toBe(newExpiry.toISOString());
    expect(row?.updatedBy).toBe(systemUserId.attributes.value);
  });

  it('extendAccountExpiry should update multiple users', async () => {
    const u1 = createMockUser({
      email: 'm1@example.com',
      username: `m1-${new UUID().attributes.value}`,
    });
    const u2 = createMockUser({
      authId: new UUID(),
      email: 'm2@example.com',
      username: `m2-${new UUID().attributes.value}`,
    });
    const s1 = await userRepo.save(u1);
    const s2 = await userRepo.save(u2);

    const newExpiry = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30); // 30 days

    // Update via entity and save for each user
    s1.updateAccountExpiry(newExpiry, systemUserId);
    s2.updateAccountExpiry(newExpiry, systemUserId);
    await userRepo.save(s1);
    await userRepo.save(s2);

    const rows = await db
      .selectFrom('identity.users')
      .select(['id', 'accountExpiry'])
      .where('id', 'in', [s1.id.attributes.value, s2.id.attributes.value])
      .execute();

    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.accountExpiry).toBeInstanceOf(Date);
      expect(new Date(row.accountExpiry!).toISOString()).toBe(newExpiry.toISOString());
    }
  });
});
