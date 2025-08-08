import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import { Role } from '@domain/entities';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgUserRepo } from './pg-user-repo';
import { CamelCasePlugin } from 'kysely';
import { NotFoundError } from '@intterra/errors';

const systemUserId = new UUID();
const authId = new UUID();
const tenantId = new UUID();
const moduleId = new UUID();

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

function createMockRole(name: string = 'Test Role', overrides: any = {}): Role {
  return new Role(
    {
      name,
      description: `Description for ${name}`,
      moduleId: moduleId,
      isActive: true,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: systemUserId,
      updatedBy: systemUserId,
    }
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

    // Setup test data
    await setupTestData();
  });

  async function setupTestData() {
    // Create tenant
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

    // Create module
    await db.insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Test Module',
        description: 'Test Module Description',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value
      })
      .execute();

    // Create tenant-module relationship
    await db.insertInto('identity.tenant_modules')
      .values({
        tenantId: tenantId.attributes.value,
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value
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

    it('should save a new user with middle name', async () => {
      const user = createMockUser({ middleName: 'William' });
      const savedUser = await userRepo.save(user);

      expect(savedUser.attributes.middleName).toBe('William');
    });

    it('should save a new user with roles', async () => {
      const role1 = createMockRole('Admin');
      const role2 = createMockRole('User');
      
      // Insert roles into database first
      await db.insertInto('identity.roles')
        .values([
          {
            id: role1.id.attributes.value,
            name: role1.attributes.name,
            description: role1.attributes.description,
            moduleId: role1.attributes.moduleId.attributes.value,
            isActive: role1.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value
          },
          {
            id: role2.id.attributes.value,
            name: role2.attributes.name,
            description: role2.attributes.description,
            moduleId: role2.attributes.moduleId.attributes.value,
            isActive: role2.attributes.isActive,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value
          }
        ])
        .execute();

      const user = createMockUser();
      user.assignRoles([role1, role2]);
      
      const savedUser = await userRepo.save(user);
      expect(savedUser.roles).toHaveLength(2);
      expect(savedUser.roles.map(r => r.attributes.name)).toContain('Admin');
      expect(savedUser.roles.map(r => r.attributes.name)).toContain('User');
    });

    it('should throw error when adding user with duplicate email', async () => {
      const user1 = createMockUser();
      await userRepo.save(user1);

      const user2 = createMockUser({
        authId: new UUID(),
        username: 'duplicateUser',
        email: user1.attributes.email
      });
      
      await expect(userRepo.save(user2)).rejects.toThrow();
    });

    it('should throw error when adding user with duplicate username', async () => {
      const user1 = createMockUser();
      await userRepo.save(user1);

      const user2 = createMockUser({
        authId: new UUID(),
        email: 'different@example.com',
        username: user1.attributes.username
      });
      
      await expect(userRepo.save(user2)).rejects.toThrow();
    });

   

    it('should update user with inactive status', async () => {
      const user = createMockUser();
     await userRepo.save(user);

      user.deactivate(systemUserId);
      const updatedUser = await userRepo.save(user);

      expect(updatedUser.attributes.isActive).toBe(false);
    });

    it('should update user roles when saving existing user', async () => {
      const role1 = createMockRole('Role1');
      const role2 = createMockRole('Role2');
      const role3 = createMockRole('Role3');

      // Insert roles into database
      await db.insertInto('identity.roles')
        .values([role1, role2, role3].map(role => ({
          id: role.id.attributes.value,
          name: role.attributes.name,
          description: role.attributes.description,
          moduleId: role.attributes.moduleId.attributes.value,
          isActive: role.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value
        })))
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
  })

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

    it('should be case-sensitive for username lookup', async () => {
      const user = createMockUser({ username: 'TestUser' });
      await userRepo.save(user);
      
      const foundUser = await userRepo.getByUsername('testuser');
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
      const role = createMockRole('DeleteTestRole');
      
      await db.insertInto('identity.roles')
        .values({
          id: role.id.attributes.value,
          name: role.attributes.name,
          description: role.attributes.description,
          moduleId: role.attributes.moduleId.attributes.value,
          isActive: role.attributes.isActive,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value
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

  describe('addAgencyAdmin', () => {
    beforeEach(async () => {
      // Create roles for agency admin
      const roles = [
        { name: 'User Admin', description: 'User Admin Role' },
        { name: 'Tenant Admin', description: 'Tenant Admin Role' },
        { name: 'Role Admin', description: 'Role Admin Role' },
        { name: 'Other Role', description: 'Some other role' }
      ];

      for (const role of roles) {
        await db.insertInto('identity.roles')
          .values({
            id: new UUID().attributes.value,
            name: role.name,
            description: role.description,
            moduleId: moduleId.attributes.value,
            isActive: true,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value
          })
          .execute();
      }
    });

    it('should throw NotFoundError when no active roles found for tenant', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      const nonExistentTenantId = new UUID();

      await expect(
        userRepo.addAgencyAdmin(savedUser.id, nonExistentTenantId, systemUserId)
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw error when inserting duplicate user roles', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);

      // Add agency admin roles first time
      await userRepo.addAgencyAdmin(savedUser.id, tenantId, systemUserId);

      // Try to add again - should throw error due to duplicate key constraint
      await expect(
        userRepo.addAgencyAdmin(savedUser.id, tenantId, systemUserId)
      ).rejects.toThrow('Failed to insert user roles');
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
        firstName: "José",
        lastName: "O'Connor-Smith",
        middleName: "María"
      });
      
      const savedUser = await userRepo.save(user);
      expect(savedUser.attributes.firstName).toBe("José");
      expect(savedUser.attributes.lastName).toBe("O'Connor-Smith");
      expect(savedUser.attributes.middleName).toBe("María");
    });

  

    it('should preserve user timestamps correctly', async () => {
      const user = createMockUser();
      const savedUser = await userRepo.save(user);
      
      const originalCreatedAt = savedUser.createdAt;
      const originalUpdatedAt = savedUser.updatedAt;

      // Wait a bit to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      // Update the user
      user.updateName('Updated', null, 'Name', systemUserId);
      const updatedUser = await userRepo.save(user);

      expect(updatedUser.createdAt).toEqual(originalCreatedAt); // Should not change
      expect(updatedUser.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime()); // Should be updated
    });
  });
});
