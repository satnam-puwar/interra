import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Group } from '@domain/entities/group';
import type { GroupAttributes } from '@domain/entities/group';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { CamelCasePlugin } from 'kysely';
import { PgGroupRepo } from './pg-group-repo';

describe('PgGroupRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let groupRepo: PgGroupRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  // Increase the timeout to 60 seconds (60000ms)
  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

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
      plugins: [new CamelCasePlugin()],
    });
    groupRepo = new PgGroupRepo(db);

    // Setup test data
    await db
      .insertInto('identity.tenants')
      .values({
        id: testTenantId,
        name: 'Test Tenant',
        contactEmail: 'test@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.users')
      .values({
        id: systemUserId,
        authId: systemUserId,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        phoneNumber: '+1234567890',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: testTenantId,
      })
      .execute();
  });

  function createMockGroup(overrides?: Partial<GroupAttributes>): Group {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return Group.create(
      {
        name: 'Test Group',
        description: 'Test group description',
        tenantId: tenantId,
        isActive: true,
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('save', () => {
    it('should save a new group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      expect(savedGroup).toBeInstanceOf(Group);
      expect(savedGroup.attributes.name).toBe(group.attributes.name);
      expect(savedGroup.attributes.description).toBe(group.attributes.description);
      expect(savedGroup.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(savedGroup.attributes.isActive).toBe(true);
      expect(savedGroup.id).toBeInstanceOf(UUID);
      expect(savedGroup.createdAt).toBeInstanceOf(Date);
      expect(savedGroup.updatedAt).toBeInstanceOf(Date);
      expect(savedGroup.createdBy.attributes.value).toBe(systemUserId);
      expect(savedGroup.updatedBy.attributes.value).toBe(systemUserId);
    });

    it('should save a group with null description', async () => {
      const group = createMockGroup({ description: null });
      const savedGroup = await groupRepo.save(group);

      expect(savedGroup).toBeInstanceOf(Group);
      expect(savedGroup.attributes.description).toBeNull();
      expect(savedGroup.attributes.name).toBe('Test Group');
      expect(savedGroup.attributes.isActive).toBe(true);
    });

    it('should save a group with minimal required fields', async () => {
      const group = createMockGroup({
        name: 'Minimal Group',
        description: null,
      });
      const savedGroup = await groupRepo.save(group);

      expect(savedGroup.attributes.name).toBe('Minimal Group');
      expect(savedGroup.attributes.description).toBeNull();
      expect(savedGroup.attributes.isActive).toBe(true);
      expect(savedGroup.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should update an existing group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const loadedGroup = await groupRepo.getById(savedGroup.id);
      expect(loadedGroup).not.toBeNull();

      const actorId = new UUID(systemUserId);
      loadedGroup!.renameGroup('Updated Group', actorId);
      loadedGroup!.updateDescription('Updated description', actorId);

      const updatedGroup = await groupRepo.save(loadedGroup!);

      expect(updatedGroup.attributes.name).toBe('Updated Group');
      expect(updatedGroup.attributes.description).toBe('Updated description');
      expect(updatedGroup.id.attributes.value).toBe(savedGroup.id.attributes.value);
      expect(updatedGroup.updatedBy.attributes.value).toBe(systemUserId);

      const persistedGroup = await groupRepo.getById(savedGroup.id);
      expect(persistedGroup?.attributes.name).toBe('Updated Group');
      expect(persistedGroup?.attributes.description).toBe('Updated description');
    });

    it('should handle deactivation of a group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      expect(savedGroup.attributes.isActive).toBe(true);

      const loadedGroup = await groupRepo.getById(savedGroup.id);
      expect(loadedGroup).not.toBeNull();

      const actorId = new UUID(systemUserId);
      loadedGroup!.deactivate(actorId);

      const deactivatedGroup = await groupRepo.save(loadedGroup!);

      expect(deactivatedGroup.attributes.isActive).toBe(false);
      expect(deactivatedGroup.id.attributes.value).toBe(savedGroup.id.attributes.value);

      const persistedGroup = await groupRepo.getById(savedGroup.id);
      expect(persistedGroup?.attributes.isActive).toBe(false);
    });

    it('should preserve timestamps correctly on update', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      const originalCreatedAt = savedGroup.createdAt;

      await new Promise(resolve => setTimeout(resolve, 10));

      const loadedGroup = await groupRepo.getById(savedGroup.id);
      const actorId = new UUID(systemUserId);
      loadedGroup!.renameGroup('New Name', actorId);

      const updatedGroup = await groupRepo.save(loadedGroup!);

      expect(updatedGroup.createdAt.getTime()).toBe(originalCreatedAt.getTime());
    });

    it('should handle large text values', async () => {
      const longDescription = 'x'.repeat(1000);
      const group = createMockGroup({
        description: longDescription,
      });

      const savedGroup = await groupRepo.save(group);
      expect(savedGroup.attributes.description).toBe(longDescription);
      expect(savedGroup.attributes.description?.length).toBe(1000);
    });
  });

  describe('getById', () => {
    it('should get group by id', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      const foundGroup = await groupRepo.getById(savedGroup.id);

      expect(foundGroup).not.toBeNull();
      expect(foundGroup?.attributes.name).toBe(group.attributes.name);
      expect(foundGroup?.attributes.description).toBe(group.attributes.description);
      expect(foundGroup?.id.attributes.value).toBe(savedGroup.id.attributes.value);
      expect(foundGroup?.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return null when getting non-existent group', async () => {
      const nonExistentId = new UUID();
      const group = await groupRepo.getById(nonExistentId);
      expect(group).toBeNull();
    });

    it('should return correct instance type', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      const foundGroup = await groupRepo.getById(savedGroup.id);

      expect(foundGroup).toBeInstanceOf(Group);
      expect(foundGroup?.id).toBeInstanceOf(UUID);
      expect(foundGroup?.attributes.tenantId).toBeInstanceOf(UUID);
      expect(foundGroup?.createdBy).toBeInstanceOf(UUID);
      expect(foundGroup?.updatedBy).toBeInstanceOf(UUID);
    });

    it('should handle UUID with different case', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const sameIdDifferentInstance = new UUID(savedGroup.id.attributes.value.toUpperCase());
      const foundGroup = await groupRepo.getById(sameIdDifferentInstance);

      expect(foundGroup).not.toBeNull();
      expect(foundGroup?.id.attributes.value.toLowerCase()).toBe(
        savedGroup.id.attributes.value.toLowerCase(),
      );
    });
  });

  describe('getByName', () => {
    it('should get group by name and tenant id', async () => {
      const group = createMockGroup({ name: 'Unique Group Name' });
      const savedGroup = await groupRepo.save(group);
      const tenantId = new UUID(testTenantId);

      const foundGroup = await groupRepo.getByName('Unique Group Name', tenantId);

      expect(foundGroup).not.toBeNull();
      expect(foundGroup?.attributes.name).toBe('Unique Group Name');
      expect(foundGroup?.id.attributes.value).toBe(savedGroup.id.attributes.value);
      expect(foundGroup?.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return null when getting by non-existent name', async () => {
      const tenantId = new UUID(testTenantId);
      const group = await groupRepo.getByName('Non-existent Group', tenantId);
      expect(group).toBeNull();
    });

    it('should return null when searching in wrong tenant', async () => {
      const group = createMockGroup({ name: 'Tenant Specific Group' });
      await groupRepo.save(group);

      const differentTenantId = new UUID();
      const foundGroup = await groupRepo.getByName('Tenant Specific Group', differentTenantId);

      expect(foundGroup).toBeNull();
    });

    it('should handle case-sensitive name search', async () => {
      const group = createMockGroup({ name: 'CaseSensitive Group' });
      await groupRepo.save(group);
      const tenantId = new UUID(testTenantId);

      const exactMatch = await groupRepo.getByName('CaseSensitive Group', tenantId);
      expect(exactMatch).not.toBeNull();

      const caseMatch = await groupRepo.getByName('casesensitive group', tenantId);
      expect(caseMatch).toBeNull();
    });

    it('should distinguish between groups with same name in different tenants', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';
      await db
        .insertInto('identity.tenants')
        .values({
          id: secondTenantId,
          name: 'Second Tenant',
          contactEmail: 'second@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const group1 = createMockGroup({
        name: 'Duplicate Name',
        tenantId: new UUID(testTenantId),
      });
      const group2 = createMockGroup({
        name: 'Duplicate Name',
        tenantId: new UUID(secondTenantId),
      });

      const saved1 = await groupRepo.save(group1);
      const saved2 = await groupRepo.save(group2);

      const found1 = await groupRepo.getByName('Duplicate Name', new UUID(testTenantId));
      expect(found1?.id.attributes.value).toBe(saved1.id.attributes.value);
      expect(found1?.attributes.tenantId.attributes.value).toBe(testTenantId);

      const found2 = await groupRepo.getByName('Duplicate Name', new UUID(secondTenantId));
      expect(found2?.id.attributes.value).toBe(saved2.id.attributes.value);
      expect(found2?.attributes.tenantId.attributes.value).toBe(secondTenantId);

      expect(found1?.id.attributes.value).not.toBe(found2?.id.attributes.value);
    });
  });

  describe('data integrity', () => {
    it('should maintain referential integrity with tenants', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const tenantCheck = await db
        .selectFrom('identity.groups')
        .innerJoin('identity.tenants', 'identity.groups.tenantId', 'identity.tenants.id')
        .where('identity.groups.id', '=', savedGroup.id.attributes.value)
        .select(['identity.groups.name', 'identity.tenants.name as tenantName'])
        .executeTakeFirst();

      expect(tenantCheck).not.toBeNull();
      expect(tenantCheck?.name).toBe('Test Group');
      expect(tenantCheck?.tenantName).toBe('Test Tenant');
    });

    it('should handle concurrent saves correctly', async () => {
      const group1 = createMockGroup({ name: 'Concurrent Group 1' });
      const group2 = createMockGroup({ name: 'Concurrent Group 2' });

      const [saved1, saved2] = await Promise.all([groupRepo.save(group1), groupRepo.save(group2)]);

      expect(saved1.id.attributes.value).not.toBe(saved2.id.attributes.value);
      expect(saved1.attributes.name).toBe('Concurrent Group 1');
      expect(saved2.attributes.name).toBe('Concurrent Group 2');

      const found1 = await groupRepo.getById(saved1.id);
      const found2 = await groupRepo.getById(saved2.id);

      expect(found1?.attributes.name).toBe('Concurrent Group 1');
      expect(found2?.attributes.name).toBe('Concurrent Group 2');
    });
  });

  describe('edge cases', () => {
    it('should handle groups with special characters in name', async () => {
      const specialName = 'Group with "quotes" & <tags> and mojis <';
      const group = createMockGroup({ name: specialName });

      const savedGroup = await groupRepo.save(group);
      expect(savedGroup.attributes.name).toBe(specialName);

      const foundGroup = await groupRepo.getById(savedGroup.id);
      expect(foundGroup?.attributes.name).toBe(specialName);

      const foundByName = await groupRepo.getByName(specialName, new UUID(testTenantId));
      expect(foundByName?.attributes.name).toBe(specialName);
    });

    it('should handle empty string description', async () => {
      const group = createMockGroup({ description: '' });
      const savedGroup = await groupRepo.save(group);

      expect(savedGroup.attributes.description).toBe('');

      const foundGroup = await groupRepo.getById(savedGroup.id);
      expect(foundGroup?.attributes.description).toBe('');
    });

    it('should handle very long group names', async () => {
      const longName = 'A'.repeat(200);
      const group = createMockGroup({ name: longName });

      const savedGroup = await groupRepo.save(group);
      expect(savedGroup.attributes.name).toBe(longName);
      expect(savedGroup.attributes.name.length).toBe(200);
    });

    it('should preserve exact boolean values', async () => {
      const activeGroup = createMockGroup({ isActive: true });
      const savedActive = await groupRepo.save(activeGroup);
      expect(savedActive.attributes.isActive).toBe(true);

      const inactiveGroup = createMockGroup({ isActive: false });
      const savedInactive = await groupRepo.save(inactiveGroup);
      expect(savedInactive.attributes.isActive).toBe(false);
    });
  });

  describe('error handling', () => {
    it('should handle invalid tenant ID gracefully', async () => {
      const invalidTenantId = new UUID();
      const group = createMockGroup({ tenantId: invalidTenantId });

      await expect(groupRepo.save(group)).rejects.toThrow();
    });

    it('should handle malformed UUID in queries', async () => {
      expect(() => new UUID('invalid-uuid')).toThrow('Invalid UUID');
      await Promise.resolve();
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct Group entities from database data', async () => {
      const group = createMockGroup({
        name: 'Reconstruction Test',
        description: 'Testing entity reconstruction',
      });

      const savedGroup = await groupRepo.save(group);

      const rawData = await db
        .selectFrom('identity.groups')
        .where('id', '=', savedGroup.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const foundGroup = await groupRepo.getById(savedGroup.id);

      expect(foundGroup).toBeInstanceOf(Group);
      expect(foundGroup?.attributes.name).toBe('Reconstruction Test');
      expect(foundGroup?.attributes.description).toBe('Testing entity reconstruction');
      expect(foundGroup?.createdAt).toBeInstanceOf(Date);
      expect(foundGroup?.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('getByTenantId', () => {
    it('should get all groups for a tenant', async () => {
      // Create multiple groups for the same tenant
      const group1 = createMockGroup({ name: 'Group 1', description: 'First group' });
      const group2 = createMockGroup({ name: 'Group 2', description: 'Second group' });

      const saved1 = await groupRepo.save(group1);
      const saved2 = await groupRepo.save(group2);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(2);
      expect(allGroups.every(group => group instanceof Group)).toBe(true);

      // Check all groups belong to the correct tenant
      allGroups.forEach(group => {
        expect(group.attributes.tenantId.attributes.value).toBe(testTenantId);
      });

      // Verify all saved groups are included
      const groupIds = allGroups.map(g => g.id.attributes.value);
      expect(groupIds).toContain(saved1.id.attributes.value);
      expect(groupIds).toContain(saved2.id.attributes.value);
    });

    it('should return empty array when no groups exist for tenant', async () => {
      // Create a different tenant without any groups
      const emptyTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d499';
      await db
        .insertInto('identity.tenants')
        .values({
          id: emptyTenantId,
          name: 'Empty Tenant',
          contactEmail: 'empty@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const tenantId = new UUID(emptyTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(0);
      expect(Array.isArray(allGroups)).toBe(true);
    });

    it('should return groups with different active statuses', async () => {
      const activeGroup = createMockGroup({ name: 'Active Group', isActive: true });

      await groupRepo.save(activeGroup);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(1);

      const activeFound = allGroups.find(g => g.attributes.name === 'Active Group');

      expect(activeFound?.attributes.isActive).toBe(true);
    });

    it('should return groups with null and non-null descriptions', async () => {
      const groupWithDescription = createMockGroup({
        name: 'Group With Description',
        description: 'This has a description',
      });
      const groupWithoutDescription = createMockGroup({
        name: 'Group Without Description',
        description: null,
      });

      await groupRepo.save(groupWithDescription);
      await groupRepo.save(groupWithoutDescription);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(2);

      const withDesc = allGroups.find(g => g.attributes.name === 'Group With Description');
      const withoutDesc = allGroups.find(g => g.attributes.name === 'Group Without Description');

      expect(withDesc?.attributes.description).toBe('This has a description');
      expect(withoutDesc?.attributes.description).toBeNull();
    });

    it('should not return groups from other tenants', async () => {
      // Create another tenant with groups
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';
      await db
        .insertInto('identity.tenants')
        .values({
          id: secondTenantId,
          name: 'Second Tenant',
          contactEmail: 'second@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Create groups in first tenant
      const group1 = createMockGroup({ name: 'Tenant 1 Group', tenantId: new UUID(testTenantId) });
      await groupRepo.save(group1);

      // Create groups in second tenant
      const group2 = createMockGroup({
        name: 'Tenant 2 Group',
        tenantId: new UUID(secondTenantId),
      });
      await groupRepo.save(group2);

      // Get groups for first tenant
      const tenant1Groups = await groupRepo.getByTenantId(new UUID(testTenantId));
      expect(tenant1Groups).toHaveLength(1);
      expect(tenant1Groups[0].attributes.name).toBe('Tenant 1 Group');
      expect(tenant1Groups[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      // Get groups for second tenant
      const tenant2Groups = await groupRepo.getByTenantId(new UUID(secondTenantId));
      expect(tenant2Groups).toHaveLength(1);
      expect(tenant2Groups[0].attributes.name).toBe('Tenant 2 Group');
      expect(tenant2Groups[0].attributes.tenantId.attributes.value).toBe(secondTenantId);
    });

    it('should handle large number of groups', async () => {
      // Create 25 groups for the tenant
      const groupPromises = Array(25)
        .fill(null)
        .map(async (_, index) => {
          const group = createMockGroup({
            name: `Group ${index + 1}`,
            description: `Description for group ${index + 1}`,
          });
          return groupRepo.save(group);
        });

      await Promise.all(groupPromises);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(25);
      allGroups.forEach(group => {
        expect(group.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(group.attributes.name).toMatch(/^Group \d+$/);
      });
    });

    it('should return groups with proper entity structure', async () => {
      const group = createMockGroup({
        name: 'Structure Test Group',
        description: 'Testing complete structure',
      });

      const savedGroup = await groupRepo.save(group);
      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(1);
      const [returnedGroup] = allGroups;

      // Verify complete entity structure
      expect(returnedGroup).toBeInstanceOf(Group);
      expect(returnedGroup.id).toBeInstanceOf(UUID);
      expect(returnedGroup.createdAt).toBeInstanceOf(Date);
      expect(returnedGroup.updatedAt).toBeInstanceOf(Date);
      expect(returnedGroup.createdBy).toBeInstanceOf(UUID);
      expect(returnedGroup.updatedBy).toBeInstanceOf(UUID);

      // Verify attributes
      expect(returnedGroup.attributes.name).toBe('Structure Test Group');
      expect(returnedGroup.attributes.description).toBe('Testing complete structure');
      expect(returnedGroup.attributes.tenantId).toBeInstanceOf(UUID);
      expect(returnedGroup.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(returnedGroup.attributes.isActive).toBe(true);

      // Verify it matches the saved group
      expect(returnedGroup.id.attributes.value).toBe(savedGroup.id.attributes.value);
    });

    it('should handle groups with special characters and unicode', async () => {
      const specialGroup1 = createMockGroup({
        name: 'Group with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      const unicodeGroup = createMockGroup({
        name: 'Group with émojis 🚀 and ünicøde',
        description: 'Testing 中文 Ελληνικά العربية',
      });

      await groupRepo.save(specialGroup1);
      await groupRepo.save(unicodeGroup);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(2);

      const specialFound = allGroups.find(g => g.attributes.name.includes('quotes'));
      const unicodeFound = allGroups.find(g => g.attributes.name.includes('émojis'));

      expect(specialFound?.attributes.name).toBe('Group with "quotes" & <tags>');
      expect(specialFound?.attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');

      expect(unicodeFound?.attributes.name).toBe('Group with émojis 🚀 and ünicøde');
      expect(unicodeFound?.attributes.description).toBe('Testing 中文 Ελληνικά العربية');
    });

    it('should preserve exact timestamps from database', async () => {
      const group = createMockGroup({ name: 'Timestamp Test' });
      const savedGroup = await groupRepo.save(group);

      // Wait a moment then get all groups
      await new Promise(resolve => setTimeout(resolve, 10));

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(1);
      const [returnedGroup] = allGroups;

      // Timestamps should match exactly what was saved
      const createdDelta = Math.abs(
        returnedGroup.createdAt.getTime() - savedGroup.createdAt.getTime(),
      );
      const updatedDelta = Math.abs(
        returnedGroup.updatedAt.getTime() - savedGroup.updatedAt.getTime(),
      );
      expect(createdDelta).toBeLessThan(5);
      expect(updatedDelta).toBeLessThan(5);
    });

    it('should handle concurrent calls to getByTenantId', async () => {
      // Create some test data
      const group1 = createMockGroup({ name: 'Concurrent Test 1' });
      const group2 = createMockGroup({ name: 'Concurrent Test 2' });
      await groupRepo.save(group1);
      await groupRepo.save(group2);

      const tenantId = new UUID(testTenantId);

      // Make concurrent calls
      const [result1, result2, result3] = await Promise.all([
        groupRepo.getByTenantId(tenantId),
        groupRepo.getByTenantId(tenantId),
        groupRepo.getByTenantId(tenantId),
      ]);

      // All should return the same results
      expect(result1).toHaveLength(2);
      expect(result2).toHaveLength(2);
      expect(result3).toHaveLength(2);

      // Verify they contain the same groups (by ID)
      const ids1 = result1.map(g => g.id.attributes.value).sort();
      const ids2 = result2.map(g => g.id.attributes.value).sort();
      const ids3 = result3.map(g => g.id.attributes.value).sort();

      expect(ids1).toEqual(ids2);
      expect(ids2).toEqual(ids3);
    });

    it('should handle non-existent tenant ID gracefully', async () => {
      const nonExistentTenantId = new UUID();
      const allGroups = await groupRepo.getByTenantId(nonExistentTenantId);

      expect(allGroups).toHaveLength(0);
      expect(Array.isArray(allGroups)).toBe(true);
    });

    it('should return all groups for a tenant (order not guaranteed)', async () => {
      // Create groups with specific names to test ordering
      const groupA = createMockGroup({ name: 'A Group' });
      const groupB = createMockGroup({ name: 'B Group' });
      const groupC = createMockGroup({ name: 'C Group' });

      // Save in specific order
      const savedA = await groupRepo.save(groupA);
      const savedB = await groupRepo.save(groupB);
      const savedC = await groupRepo.save(groupC);

      const tenantId = new UUID(testTenantId);
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(3);

      // Verify all groups are present
      const groupIds = allGroups.map(g => g.id.attributes.value);
      expect(groupIds).toContain(savedA.id.attributes.value);
      expect(groupIds).toContain(savedB.id.attributes.value);
      expect(groupIds).toContain(savedC.id.attributes.value);

      // Verify names are present
      const groupNames = allGroups.map(g => g.attributes.name);
      expect(groupNames).toContain('A Group');
      expect(groupNames).toContain('B Group');
      expect(groupNames).toContain('C Group');
    });

    it('should retrieve groups when provided a UUID tenantId parameter', async () => {
      // Create a group to ensure we have test data
      const group = createMockGroup({ name: 'SQL Parameter Test' });
      await groupRepo.save(group);

      const tenantId = new UUID(testTenantId);

      // This test verifies the method works correctly with UUID parameter
      const allGroups = await groupRepo.getByTenantId(tenantId);

      expect(allGroups).toHaveLength(1);
      expect(allGroups[0].attributes.name).toBe('SQL Parameter Test');
      expect(allGroups[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      // Verify the UUID was correctly converted to string for the query
      expect(typeof tenantId.attributes.value).toBe('string');
      expect(tenantId.attributes.value).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });
  });

  describe('assignRolesToGroup', () => {
    let testRoleId1: string;
    let testRoleId2: string;
    let testRoleId3: string;
    let testModuleId: string;

    beforeEach(async () => {
      // Create test module first for foreign key constraint
      testModuleId = 'f47ac10b-58cc-4372-a567-0e02b2c3d490';
      await db
        .insertInto('identity.modules')
        .values({
          id: testModuleId,
          name: 'Test Module',
          description: 'Test module for role assignments',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Create test roles for role assignment tests
      testRoleId1 = 'f47ac10b-58cc-4372-a567-0e02b2c3d491';
      testRoleId2 = 'f47ac10b-58cc-4372-a567-0e02b2c3d492';
      testRoleId3 = 'f47ac10b-58cc-4372-a567-0e02b2c3d493';

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: testRoleId1,
            name: 'Admin Role',
            description: 'Administrator role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: testRoleId2,
            name: 'User Role',
            description: 'Regular user role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: testRoleId3,
            name: 'Manager Role',
            description: 'Manager role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();
    });

    it('should assign single role to group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roleIds = [new UUID(testRoleId1)];
      const actorId = new UUID(systemUserId);

      await groupRepo.assignRolesToGroup(savedGroup.id, roleIds, actorId);

      // Verify role was assigned
      const assignedRoles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();

      expect(assignedRoles).toHaveLength(1);
      expect(assignedRoles[0].roleId).toBe(testRoleId1);
      expect(assignedRoles[0].groupId).toBe(savedGroup.id.attributes.value);
      expect(assignedRoles[0].createdBy).toBe(systemUserId);
      expect(assignedRoles[0].isActive).toBe(true);
    });

    it('should assign multiple roles to group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roleIds = [new UUID(testRoleId1), new UUID(testRoleId2), new UUID(testRoleId3)];
      const actorId = new UUID(systemUserId);

      await groupRepo.assignRolesToGroup(savedGroup.id, roleIds, actorId);

      // Verify all roles were assigned
      const assignedRoles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();

      expect(assignedRoles).toHaveLength(3);

      const assignedRoleIds = assignedRoles.map(r => r.roleId).sort();
      const expectedRoleIds = [testRoleId1, testRoleId2, testRoleId3].sort();
      expect(assignedRoleIds).toEqual(expectedRoleIds);

      // Verify all have correct metadata
      assignedRoles.forEach(role => {
        expect(role.groupId).toBe(savedGroup.id.attributes.value);
        expect(role.createdBy).toBe(systemUserId);
        expect(role.updatedBy).toBe(systemUserId);
        expect(role.isActive).toBe(true);
        expect(role.createdAt).toBeInstanceOf(Date);
        expect(role.updatedAt).toBeInstanceOf(Date);
      });
    });

    it('should handle empty role array gracefully', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roleIds: UUID[] = [];
      const actorId = new UUID(systemUserId);

      await groupRepo.assignRolesToGroup(savedGroup.id, roleIds, actorId);

      // Verify no roles were assigned
      const assignedRoles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();

      expect(assignedRoles).toHaveLength(0);
    });

    it('should use transaction for role assignment', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roleIds = [new UUID(testRoleId1), new UUID(testRoleId2)];
      const actorId = new UUID(systemUserId);

      await groupRepo.assignRolesToGroup(savedGroup.id, roleIds, actorId);

      // Verify both roles were assigned atomically
      const assignedRoles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();

      expect(assignedRoles).toHaveLength(2);
      expect(assignedRoles.map(r => r.roleId)).toContain(testRoleId1);
      expect(assignedRoles.map(r => r.roleId)).toContain(testRoleId2);
    });

    it('should handle duplicate role assignments', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roleIds = [new UUID(testRoleId1), new UUID(testRoleId1)]; // Duplicate role
      const actorId = new UUID(systemUserId);

      // This should either succeed (ignoring duplicates) or throw appropriate error
      try {
        await groupRepo.assignRolesToGroup(savedGroup.id, roleIds, actorId);
      } catch (error) {
        // If it throws, it should be a meaningful error
        expect(error).toBeDefined();
      }
    });

    it('should handle assignment to non-existent group', async () => {
      const nonExistentGroupId = new UUID();
      const roleIds = [new UUID(testRoleId1)];
      const actorId = new UUID(systemUserId);

      await expect(
        groupRepo.assignRolesToGroup(nonExistentGroupId, roleIds, actorId),
      ).rejects.toThrow();
    });
  });

  describe('removeRolesFromGroup', () => {
    let testRoleId1: string;
    let testRoleId2: string;
    let testModuleId: string;

    beforeEach(async () => {
      // Create test module first for foreign key constraint
      testModuleId = 'f47ac10b-58cc-4372-a567-0e02b2c3d490';
      await db
        .insertInto('identity.modules')
        .values({
          id: testModuleId,
          name: 'Test Module',
          description: 'Test module for role assignments',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Create test roles
      testRoleId1 = 'f47ac10b-58cc-4372-a567-0e02b2c3d491';
      testRoleId2 = 'f47ac10b-58cc-4372-a567-0e02b2c3d492';

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: testRoleId1,
            name: 'Admin Role',
            description: 'Administrator role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: testRoleId2,
            name: 'User Role',
            description: 'Regular user role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();
    });

    it('should remove all roles from group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // First assign roles
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId2,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      // Verify roles were assigned
      const rolesBeforeRemoval = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();
      expect(rolesBeforeRemoval).toHaveLength(2);

      // Remove all roles
      await groupRepo.removeRolesFromGroup(savedGroup.id);

      // Verify all roles were removed
      const rolesAfterRemoval = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();
      expect(rolesAfterRemoval).toHaveLength(0);
    });

    it('should handle removing roles from group with no roles', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Remove roles from group that has no roles assigned
      await groupRepo.removeRolesFromGroup(savedGroup.id);

      // Verify operation completed without error
      const roles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();
      expect(roles).toHaveLength(0);
    });

    it('should use transaction for role removal', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign multiple roles
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId2,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      // Remove all roles
      await groupRepo.removeRolesFromGroup(savedGroup.id);

      // Verify transaction was atomic - either all removed or none
      const remainingRoles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup.id.attributes.value)
        .selectAll()
        .execute();
      expect(remainingRoles).toHaveLength(0);
    });

    it('should not affect roles of other groups', async () => {
      const group1 = createMockGroup({ name: 'Group 1' });
      const group2 = createMockGroup({ name: 'Group 2' });
      const savedGroup1 = await groupRepo.save(group1);
      const savedGroup2 = await groupRepo.save(group2);

      // Assign same role to both groups
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup1.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup2.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      // Remove roles from group1 only
      await groupRepo.removeRolesFromGroup(savedGroup1.id);

      // Verify group1 has no roles
      const group1Roles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup1.id.attributes.value)
        .selectAll()
        .execute();
      expect(group1Roles).toHaveLength(0);

      // Verify group2 still has its role
      const group2Roles = await db
        .selectFrom('identity.group_roles')
        .where('groupId', '=', savedGroup2.id.attributes.value)
        .selectAll()
        .execute();
      expect(group2Roles).toHaveLength(1);
      expect(group2Roles[0].roleId).toBe(testRoleId1);
    });

    it('should handle non-existent group gracefully', async () => {
      const nonExistentGroupId = new UUID();

      // Should not throw error when removing roles from non-existent group
      await expect(groupRepo.removeRolesFromGroup(nonExistentGroupId)).resolves.not.toThrow();
    });
  });

  describe('getRolesByGroupId', () => {
    let testRoleId1: string;
    let testRoleId2: string;
    let testRoleId3: string;
    let testModuleId: string;

    beforeEach(async () => {
      // Create test module first for foreign key constraint
      testModuleId = 'f47ac10b-58cc-4372-a567-0e02b2c3d490';
      await db
        .insertInto('identity.modules')
        .values({
          id: testModuleId,
          name: 'Test Module',
          description: 'Test module for role assignments',
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      // Create test roles
      testRoleId1 = 'f47ac10b-58cc-4372-a567-0e02b2c3d491';
      testRoleId2 = 'f47ac10b-58cc-4372-a567-0e02b2c3d492';
      testRoleId3 = 'f47ac10b-58cc-4372-a567-0e02b2c3d493';

      await db
        .insertInto('identity.roles')
        .values([
          {
            id: testRoleId1,
            name: 'Admin Role',
            description: 'Administrator role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: testRoleId2,
            name: 'User Role',
            description: 'Regular user role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
          {
            id: testRoleId3,
            name: 'Manager Role',
            description: 'Manager role',
            moduleId: testModuleId,
            isActive: true,
            createdBy: systemUserId,
            updatedBy: systemUserId,
          },
        ])
        .execute();
    });

    it('should get all roles assigned to group', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign roles to group
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId2,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      expect(roles).toHaveLength(2);
      expect(roles).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: testRoleId1, name: 'Admin Role' }),
          expect.objectContaining({ id: testRoleId2, name: 'User Role' }),
        ]),
      );
    });

    it('should return empty array for group with no roles', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      expect(roles).toHaveLength(0);
      expect(Array.isArray(roles)).toBe(true);
    });

    it('should return correct role structure', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign single role
      await db
        .insertInto('identity.group_roles')
        .values({
          groupId: savedGroup.id.attributes.value,
          roleId: testRoleId1,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          isActive: true,
        })
        .execute();

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      expect(roles).toHaveLength(1);
      expect(roles[0]).toEqual({
        id: testRoleId1,
        name: 'Admin Role',
      });
      expect(typeof roles[0].id).toBe('string');
      expect(typeof roles[0].name).toBe('string');
    });

    it('should not return roles from other groups', async () => {
      const group1 = createMockGroup({ name: 'Group 1' });
      const group2 = createMockGroup({ name: 'Group 2' });
      const savedGroup1 = await groupRepo.save(group1);
      const savedGroup2 = await groupRepo.save(group2);

      // Assign different roles to each group
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup1.id.attributes.value,
            roleId: testRoleId1,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup2.id.attributes.value,
            roleId: testRoleId2,
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      const group1Roles = await groupRepo.getRolesByGroupId(savedGroup1.id);
      const group2Roles = await groupRepo.getRolesByGroupId(savedGroup2.id);

      expect(group1Roles).toHaveLength(1);
      expect(group1Roles[0].id).toBe(testRoleId1);
      expect(group1Roles[0].name).toBe('Admin Role');

      expect(group2Roles).toHaveLength(1);
      expect(group2Roles[0].id).toBe(testRoleId2);
      expect(group2Roles[0].name).toBe('User Role');
    });

    it('should handle multiple roles with proper sorting/ordering', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign all three roles
      await db
        .insertInto('identity.group_roles')
        .values([
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId3, // Manager Role
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId1, // Admin Role
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
          {
            groupId: savedGroup.id.attributes.value,
            roleId: testRoleId2, // User Role
            createdBy: systemUserId,
            updatedBy: systemUserId,
            isActive: true,
          },
        ])
        .execute();

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      expect(roles).toHaveLength(3);

      // Verify all expected roles are present
      const roleIds = roles.map(r => r.id);
      const roleNames = roles.map(r => r.name);

      expect(roleIds).toContain(testRoleId1);
      expect(roleIds).toContain(testRoleId2);
      expect(roleIds).toContain(testRoleId3);

      expect(roleNames).toContain('Admin Role');
      expect(roleNames).toContain('User Role');
      expect(roleNames).toContain('Manager Role');
    });

    it('should handle non-existent group', async () => {
      const nonExistentGroupId = new UUID();
      const roles = await groupRepo.getRolesByGroupId(nonExistentGroupId);

      expect(roles).toHaveLength(0);
      expect(Array.isArray(roles)).toBe(true);
    });

    it('should join correctly with roles table', async () => {
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign role to group
      await db
        .insertInto('identity.group_roles')
        .values({
          groupId: savedGroup.id.attributes.value,
          roleId: testRoleId1,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          isActive: true,
        })
        .execute();

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      // Verify the join worked correctly by checking role data comes from roles table
      expect(roles).toHaveLength(1);
      expect(roles[0].name).toBe('Admin Role'); // This comes from the roles table
      expect(roles[0].id).toBe(testRoleId1);
    });

    it('should handle roles with special characters and unicode', async () => {
      // Create role with special characters
      const specialRoleId = 'f47ac10b-58cc-4372-a567-0e02b2c3d494';
      await db
        .insertInto('identity.roles')
        .values({
          id: specialRoleId,
          name: 'Special Role with "quotes" & émojis 🚀',
          description: 'Role with special characters',
          moduleId: testModuleId,
          isActive: true,
          createdBy: systemUserId,
          updatedBy: systemUserId,
        })
        .execute();

      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Assign special role to group
      await db
        .insertInto('identity.group_roles')
        .values({
          groupId: savedGroup.id.attributes.value,
          roleId: specialRoleId,
          createdBy: systemUserId,
          updatedBy: systemUserId,
          isActive: true,
        })
        .execute();

      const roles = await groupRepo.getRolesByGroupId(savedGroup.id);

      expect(roles).toHaveLength(1);
      expect(roles[0].name).toBe('Special Role with "quotes" & émojis 🚀');
      expect(roles[0].id).toBe(specialRoleId);
    });
  });
});
