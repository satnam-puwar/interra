import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Group } from '@domain/entities/group';
import type { GroupAttributes } from '@domain/entities/group';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgGroupRepo } from './pg-group-repo';
import { CamelCasePlugin } from 'kysely';

describe('PgGroupRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let groupRepo: PgGroupRepo;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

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
      plugins: [new CamelCasePlugin()]
    });
    groupRepo = new PgGroupRepo(db);

    // Setup test data
    // First create the test tenant
    await db.insertInto('identity.tenants')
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

    // Then create the system user with the tenant reference
    await db.insertInto('identity.users')
      .values({
        id: systemUserId,
        authId: systemUserId,
        firstName: 'System',
        lastName: 'User',
        email: 'system@example.com',
        username: 'system',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: testTenantId,
      })
      .execute();
  });

  function createMockGroup(overrides?: Partial<GroupAttributes>): Group {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return Group.create({
      name: 'Test Group',
      description: 'Test group description',
      tenantId: tenantId,
      isActive: true,
      ...overrides,
    }, new UUID(systemUserId), new UUID(systemUserId));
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
      // First create and save a group
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Load the group and modify it
      const loadedGroup = await groupRepo.getById(savedGroup.id);
      expect(loadedGroup).not.toBeNull();

      // Update the group using domain methods
      const actorId = new UUID(systemUserId);
      loadedGroup!.renameGroup('Updated Group', actorId);
      loadedGroup!.updateDescription('Updated description', actorId);

      // Save the updated group
      const updatedGroup = await groupRepo.save(loadedGroup!);

      expect(updatedGroup.attributes.name).toBe('Updated Group');
      expect(updatedGroup.attributes.description).toBe('Updated description');
      expect(updatedGroup.id.attributes.value).toBe(savedGroup.id.attributes.value);
      expect(updatedGroup.updatedBy.attributes.value).toBe(systemUserId);

      // Verify the update persisted
      const persistedGroup = await groupRepo.getById(savedGroup.id);
      expect(persistedGroup?.attributes.name).toBe('Updated Group');
      expect(persistedGroup?.attributes.description).toBe('Updated description');
    });

    it('should handle deactivation of a group', async () => {
      // Create and save an active group
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      expect(savedGroup.attributes.isActive).toBe(true);

      // Load and deactivate the group
      const loadedGroup = await groupRepo.getById(savedGroup.id);
      expect(loadedGroup).not.toBeNull();

      const actorId = new UUID(systemUserId);
      loadedGroup!.deactivate(actorId);

      // Save the deactivated group
      const deactivatedGroup = await groupRepo.save(loadedGroup!);

      expect(deactivatedGroup.attributes.isActive).toBe(false);
      expect(deactivatedGroup.id.attributes.value).toBe(savedGroup.id.attributes.value);

      // Verify deactivation persisted
      const persistedGroup = await groupRepo.getById(savedGroup.id);
      expect(persistedGroup?.attributes.isActive).toBe(false);
    });

    it('should preserve timestamps correctly on update', async () => {
      // Create and save a group
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);
      const originalCreatedAt = savedGroup.createdAt;
      const originalUpdatedAt = savedGroup.updatedAt;

      // Wait a bit to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      // Load and update the group
      const loadedGroup = await groupRepo.getById(savedGroup.id);
      const actorId = new UUID(systemUserId);
      loadedGroup!.renameGroup('New Name', actorId);

      const updatedGroup = await groupRepo.save(loadedGroup!);

      // createdAt should remain the same, updatedAt should be different
      expect(updatedGroup.createdAt.getTime()).toBe(originalCreatedAt.getTime());
      expect(updatedGroup.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
    });

    it('should handle large text values', async () => {
      const longDescription = 'x'.repeat(1000);
      const group = createMockGroup({
        description: longDescription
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

      // Create UUID with same value but potentially different case handling
      const sameIdDifferentInstance = new UUID(savedGroup.id.attributes.value.toUpperCase());
      const foundGroup = await groupRepo.getById(sameIdDifferentInstance);

      expect(foundGroup).not.toBeNull();
      expect(foundGroup?.id.attributes.value.toLowerCase()).toBe(savedGroup.id.attributes.value.toLowerCase());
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
      // Create group in test tenant
      const group = createMockGroup({ name: 'Tenant Specific Group' });
      await groupRepo.save(group);

      // Search in different tenant
      const differentTenantId = new UUID();
      const foundGroup = await groupRepo.getByName('Tenant Specific Group', differentTenantId);

      expect(foundGroup).toBeNull();
    });

    it('should handle case-sensitive name search', async () => {
      const group = createMockGroup({ name: 'CaseSensitive Group' });
      await groupRepo.save(group);
      const tenantId = new UUID(testTenantId);

      // Exact case match should work
      const exactMatch = await groupRepo.getByName('CaseSensitive Group', tenantId);
      expect(exactMatch).not.toBeNull();

      // Different case should not match (assuming case-sensitive search)
      const caseMatch = await groupRepo.getByName('casesensitive group', tenantId);
      expect(caseMatch).toBeNull();
    });

    it('should distinguish between groups with same name in different tenants', async () => {
      // Create another tenant
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d481';
      await db.insertInto('identity.tenants')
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

      // Create groups with same name in different tenants
      const group1 = createMockGroup({
        name: 'Duplicate Name',
        tenantId: new UUID(testTenantId)
      });
      const group2 = createMockGroup({
        name: 'Duplicate Name',
        tenantId: new UUID(secondTenantId)
      });

      const saved1 = await groupRepo.save(group1);
      const saved2 = await groupRepo.save(group2);

      // Should find group1 in first tenant
      const found1 = await groupRepo.getByName('Duplicate Name', new UUID(testTenantId));
      expect(found1?.id.attributes.value).toBe(saved1.id.attributes.value);
      expect(found1?.attributes.tenantId.attributes.value).toBe(testTenantId);

      // Should find group2 in second tenant
      const found2 = await groupRepo.getByName('Duplicate Name', new UUID(secondTenantId));
      expect(found2?.id.attributes.value).toBe(saved2.id.attributes.value);
      expect(found2?.attributes.tenantId.attributes.value).toBe(secondTenantId);

      // Should be different groups
      expect(found1?.id.attributes.value).not.toBe(found2?.id.attributes.value);
    });
  });

  describe('data integrity', () => {
    it('should maintain referential integrity with tenants', async () => {
      // This test ensures groups are properly linked to tenants
      const group = createMockGroup();
      const savedGroup = await groupRepo.save(group);

      // Verify the group references the correct tenant
      const tenantCheck = await db
        .selectFrom('identity.groups')
        .innerJoin('identity.tenants', 'identity.groups.tenantId', 'identity.tenants.id')
        .where('identity.groups.id', '=', savedGroup.id.attributes.value)
        .select([
          'identity.groups.name',
          'identity.tenants.name as tenantName'
        ])
        .executeTakeFirst();

      expect(tenantCheck).not.toBeNull();
      expect(tenantCheck?.name).toBe('Test Group');
      expect(tenantCheck?.tenantName).toBe('Test Tenant');
    });

    it('should handle concurrent saves correctly', async () => {
      const group1 = createMockGroup({ name: 'Concurrent Group 1' });
      const group2 = createMockGroup({ name: 'Concurrent Group 2' });

      // Save groups concurrently
      const [saved1, saved2] = await Promise.all([
        groupRepo.save(group1),
        groupRepo.save(group2)
      ]);

      expect(saved1.id.attributes.value).not.toBe(saved2.id.attributes.value);
      expect(saved1.attributes.name).toBe('Concurrent Group 1');
      expect(saved2.attributes.name).toBe('Concurrent Group 2');

      // Verify both are persisted
      const found1 = await groupRepo.getById(saved1.id);
      const found2 = await groupRepo.getById(saved2.id);

      expect(found1?.attributes.name).toBe('Concurrent Group 1');
      expect(found2?.attributes.name).toBe('Concurrent Group 2');
    });
  });

  describe('edge cases', () => {
    it('should handle groups with special characters in name', async () => {
      const specialName = 'Group with "quotes" & <tags> and �mojis <�';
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
      // Test true
      const activeGroup = createMockGroup({ isActive: true });
      const savedActive = await groupRepo.save(activeGroup);
      expect(savedActive.attributes.isActive).toBe(true);

      // Test false
      const inactiveGroup = createMockGroup({ isActive: false });
      const savedInactive = await groupRepo.save(inactiveGroup);
      expect(savedInactive.attributes.isActive).toBe(false);
    });
  });

  describe('error handling', () => {
    it('should handle invalid tenant ID gracefully', async () => {
      const invalidTenantId = new UUID(); // Non-existent tenant
      const group = createMockGroup({ tenantId: invalidTenantId });

      // This should fail due to foreign key constraint
      await expect(groupRepo.save(group)).rejects.toThrow();
    });

    it('should handle malformed UUID in queries', async () => {
      // This test is more about ensuring the UUID class handles validation
      // The repository should not receive malformed UUIDs due to UUID class validation
      expect(() => new UUID('invalid-uuid')).toThrow('Invalid UUID');
      await Promise.resolve();
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct Group entities from database data', async () => {
      const group = createMockGroup({
        name: 'Reconstruction Test',
        description: 'Testing entity reconstruction'
      });

      const savedGroup = await groupRepo.save(group);

      // Get the raw data from database
      const rawData = await db
        .selectFrom('identity.groups')
        .where('id', '=', savedGroup.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      // The repository should reconstruct this properly
      const foundGroup = await groupRepo.getById(savedGroup.id);

      expect(foundGroup).toBeInstanceOf(Group);
      expect(foundGroup?.attributes.name).toBe('Reconstruction Test');
      expect(foundGroup?.attributes.description).toBe('Testing entity reconstruction');
      expect(foundGroup?.createdAt).toBeInstanceOf(Date);
      expect(foundGroup?.updatedAt).toBeInstanceOf(Date);
    });
  });
});