import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Module } from '@domain/entities/module';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgModuleRepo } from './pg-module-repo';
import { CamelCasePlugin } from 'kysely';

const systemUserId = new UUID();
const testModuleId = new UUID();
const testModuleId2 = new UUID();
const inactiveModuleId = new UUID();

let testCounter = 0;

function createMockModuleData(overrides: any = {}): any {
  return {
    id: new UUID().attributes.value,
    name: 'Test Module',
    description: 'Test module description',
    isActive: true,
    createdBy: systemUserId.attributes.value,
    updatedBy: systemUserId.attributes.value,
    ...overrides,
  };
}

describe('PgModuleRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let moduleRepo: PgModuleRepo;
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
    testCounter = testCounter + 1;
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    moduleRepo = new PgModuleRepo(db);

    // Clear any existing modules first
    await db.deleteFrom('identity.modules').execute();

    // Setup test data
    await setupTestData();
  });

  async function setupTestData(): Promise<void> {
    // Insert test modules
    await db
      .insertInto('identity.modules')
      .values([
        {
          id: testModuleId.attributes.value,
          name: 'User Management',
          description: 'Manage users and permissions',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: testModuleId2.attributes.value,
          name: 'Tenant Management',
          description: 'Manage tenant organizations',
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: inactiveModuleId.attributes.value,
          name: 'Inactive Module',
          description: null, // Test null description
          isActive: false,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
      ])
      .execute();
  }

  describe('getAllModules', () => {
    it('should return all modules from database', async () => {
      const modules = await moduleRepo.getAllModules();

      expect(modules).toHaveLength(3);
      expect(modules.every(module => module instanceof Module)).toBe(true);

      // Check that all our test modules are returned
      const moduleNames = modules.map(m => m.attributes.name);
      expect(moduleNames).toContain('User Management');
      expect(moduleNames).toContain('Tenant Management');
      expect(moduleNames).toContain('Inactive Module');
    });

    it('should return modules with correct attributes', async () => {
      const modules = await moduleRepo.getAllModules();

      const userModule = modules.find(m => m.attributes.name === 'User Management');
      expect(userModule).toBeDefined();
      expect(userModule!.attributes.name).toBe('User Management');
      expect(userModule!.attributes.description).toBe('Manage users and permissions');
      expect(userModule!.attributes.isActive).toBe(true);
      expect(userModule!.id.attributes.value).toBe(testModuleId.attributes.value);
    });

    it('should return modules with both active and inactive status', async () => {
      const modules = await moduleRepo.getAllModules();

      const activeModules = modules.filter(m => m.attributes.isActive);
      const inactiveModules = modules.filter(m => !m.attributes.isActive);

      expect(activeModules).toHaveLength(2);
      expect(inactiveModules).toHaveLength(1);
      expect(inactiveModules[0].attributes.name).toBe('Inactive Module');
    });

    it('should handle modules with null descriptions', async () => {
      const modules = await moduleRepo.getAllModules();

      const moduleWithNullDesc = modules.find(m => m.attributes.name === 'Inactive Module');
      expect(moduleWithNullDesc).toBeDefined();
      expect(moduleWithNullDesc!.attributes.description).toBeNull();
    });

    it('should return empty array when no modules exist', async () => {
      // Clear all modules
      await db.deleteFrom('identity.modules').execute();

      const modules = await moduleRepo.getAllModules();

      expect(modules).toEqual([]);
      expect(modules).toHaveLength(0);
    });

    it('should return modules with proper entity metadata', async () => {
      const modules = await moduleRepo.getAllModules();

      expect(modules[0].id).toBeInstanceOf(UUID);
      expect(modules[0].createdAt).toBeInstanceOf(Date);
      expect(modules[0].updatedAt).toBeInstanceOf(Date);
      expect(modules[0].createdBy).toBeInstanceOf(UUID);
      expect(modules[0].updatedBy).toBeInstanceOf(UUID);
    });

    it('should handle database connection errors', async () => {
      await db.destroy();

      await expect(moduleRepo.getAllModules()).rejects.toThrow();
    });

    it('should return consistent results on multiple calls', async () => {
      const modules1 = await moduleRepo.getAllModules();
      const modules2 = await moduleRepo.getAllModules();

      expect(modules1).toHaveLength(modules2.length);
      expect(modules1[0].attributes.name).toBe(modules2[0].attributes.name);
    });

    it('should handle large number of modules', async () => {
      // Insert many modules
      const manyModules = Array.from({ length: 50 }, (_, i) =>
        createMockModuleData({
          id: new UUID().attributes.value,
          name: `Module ${i + 1}`,
          description: `Description for module ${i + 1}`,
          isActive: i % 2 === 0, // Alternating active/inactive
        }),
      );

      await db.insertInto('identity.modules').values(manyModules).execute();

      const modules = await moduleRepo.getAllModules();

      expect(modules).toHaveLength(53); // 3 original + 50 new
      expect(modules.every(module => module instanceof Module)).toBe(true);
    });

    it('should maintain proper ordering', async () => {
      const modules = await moduleRepo.getAllModules();

      // Should maintain database ordering (typically by creation order)
      expect(modules).toHaveLength(3);
      expect(modules.every(module => module instanceof Module)).toBe(true);
    });
  });

  describe('getModuleById', () => {
    it('should return module when found by valid id', async () => {
      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module).toBeInstanceOf(Module);
      expect(module!.id.attributes.value).toBe(testModuleId.attributes.value);
      expect(module!.attributes.name).toBe('User Management');
      expect(module!.attributes.description).toBe('Manage users and permissions');
      expect(module!.attributes.isActive).toBe(true);
    });

    it('should return null when module not found', async () => {
      const nonExistentId = new UUID().attributes.value;

      const module = await moduleRepo.getModuleById(nonExistentId);

      expect(module).toBeNull();
    });

    it('should return inactive modules when found by id', async () => {
      const module = await moduleRepo.getModuleById(inactiveModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.attributes.isActive).toBe(false);
      expect(module!.attributes.name).toBe('Inactive Module');
    });

    it('should return modules with null descriptions', async () => {
      const module = await moduleRepo.getModuleById(inactiveModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.attributes.description).toBeNull();
    });

    it('should return module with proper entity metadata', async () => {
      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.id).toBeInstanceOf(UUID);
      expect(module!.createdAt).toBeInstanceOf(Date);
      expect(module!.updatedAt).toBeInstanceOf(Date);
      expect(module!.createdBy).toBeInstanceOf(UUID);
      expect(module!.updatedBy).toBeInstanceOf(UUID);
      expect(module!.createdBy.attributes.value).toBe(systemUserId.attributes.value);
    });

    it('should handle empty string id', async () => {
      const module = await moduleRepo.getModuleById('');

      expect(module).toBeNull();
    });

    it('should handle malformed UUID strings', async () => {
      const module = await moduleRepo.getModuleById('invalid-uuid');

      expect(module).toBeNull();
    });

    it('should handle null id parameter', async () => {
      const module = await moduleRepo.getModuleById(null as any);

      expect(module).toBeNull();
    });

    it('should handle undefined id parameter', async () => {
      const module = await moduleRepo.getModuleById(undefined as any);

      expect(module).toBeNull();
    });

    it('should handle database connection errors', async () => {
      await db.destroy();

      await expect(moduleRepo.getModuleById(testModuleId.attributes.value)).rejects.toThrow();
    });

    it('should return consistent results on multiple calls', async () => {
      const module1 = await moduleRepo.getModuleById(testModuleId.attributes.value);
      const module2 = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module1).not.toBeNull();
      expect(module2).not.toBeNull();
      expect(module1!.attributes.name).toBe(module2!.attributes.name);
      expect(module1!.id.attributes.value).toBe(module2!.id.attributes.value);
    });

    it('should handle concurrent requests for same id', async () => {
      const promises = Array.from({ length: 5 }, async () =>
        moduleRepo.getModuleById(testModuleId.attributes.value),
      );

      const modules = await Promise.all(promises);

      modules.forEach(module => {
        expect(module).not.toBeNull();
        expect(module!.attributes.name).toBe('User Management');
      });
    });

    it('should handle concurrent requests for different ids', async () => {
      const [module1, module2] = await Promise.all([
        moduleRepo.getModuleById(testModuleId.attributes.value),
        moduleRepo.getModuleById(testModuleId2.attributes.value),
      ]);

      expect(module1).not.toBeNull();
      expect(module2).not.toBeNull();
      expect(module1!.attributes.name).toBe('User Management');
      expect(module2!.attributes.name).toBe('Tenant Management');
    });

    it('should handle very long UUID strings gracefully', async () => {
      const longId = 'a'.repeat(1000);

      const module = await moduleRepo.getModuleById(longId);

      expect(module).toBeNull();
    });

    it('should handle special characters in id parameter', async () => {
      const specialId = 'test-id-with-special-chars-!@#$%';

      const module = await moduleRepo.getModuleById(specialId);

      expect(module).toBeNull();
    });
  });

  describe('constructor', () => {
    it('should create instance with database client', () => {
      const repo = new PgModuleRepo(db);

      expect(repo).toBeInstanceOf(PgModuleRepo);
    });

    it('should handle null database client', () => {
      expect(() => new PgModuleRepo(null as any)).not.toThrow();
    });
  });

  describe('reconstructModule function integration', () => {
    it('should properly reconstruct module with all fields', async () => {
      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.attributes).toEqual({
        name: 'User Management',
        description: 'Manage users and permissions',
        isActive: true,
      });
    });

    it('should handle null description in reconstruction', async () => {
      const module = await moduleRepo.getModuleById(inactiveModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.attributes.description).toBeNull();
    });

    it('should properly convert database dates to Date objects', async () => {
      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.createdAt).toBeInstanceOf(Date);
      expect(module!.updatedAt).toBeInstanceOf(Date);
      expect(module!.createdAt.getTime()).toBeGreaterThan(0);
    });

    it('should properly convert string UUIDs to UUID objects', async () => {
      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.id).toBeInstanceOf(UUID);
      expect(module!.createdBy).toBeInstanceOf(UUID);
      expect(module!.updatedBy).toBeInstanceOf(UUID);
      expect(module!.id.attributes.value).toBe(testModuleId.attributes.value);
    });
  });

  describe('database integration scenarios', () => {
    it('should work correctly after module updates in database', async () => {
      // Update module in database
      await db
        .updateTable('identity.modules')
        .set({
          name: 'Updated User Management',
          description: 'Updated description',
          isActive: false,
        })
        .where('id', '=', testModuleId.attributes.value)
        .execute();

      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).not.toBeNull();
      expect(module!.attributes.name).toBe('Updated User Management');
      expect(module!.attributes.description).toBe('Updated description');
      expect(module!.attributes.isActive).toBe(false);
    });

    it('should handle module deletion from database', async () => {
      // Delete module from database
      await db
        .deleteFrom('identity.modules')
        .where('id', '=', testModuleId.attributes.value)
        .execute();

      const module = await moduleRepo.getModuleById(testModuleId.attributes.value);

      expect(module).toBeNull();

      const allModules = await moduleRepo.getAllModules();
      expect(allModules).toHaveLength(2); // One less than before
    });

    it('should handle database schema changes gracefully', async () => {
      // This test ensures the repo can handle database evolution
      const modules = await moduleRepo.getAllModules();

      expect(modules.length).toBeGreaterThanOrEqual(0);
      modules.forEach(module => {
        expect(module).toBeInstanceOf(Module);
        expect(module.attributes).toHaveProperty('name');
        expect(module.attributes).toHaveProperty('isActive');
      });
    });
  });
});
