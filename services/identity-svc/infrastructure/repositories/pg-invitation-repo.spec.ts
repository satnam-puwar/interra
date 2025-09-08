import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgInvitationRepo } from './pg-invitation-repo';
import { CamelCasePlugin } from 'kysely';
import type { CreateInvitationData } from '@domain/interfaces/invitation-repo';
import type { InvitationTargetAudience } from '@domain/interfaces/invitation-service';

const systemUserId = new UUID();
const tenantId = new UUID();
const moduleId = new UUID();

function createMockInvitationData(
  overrides: Partial<CreateInvitationData> = {},
): CreateInvitationData {
  return {
    tenantId: new UUID(),
    purpose: 'Test invitation purpose',
    token: 'test-token-123',
    targetAudience: 'MY_AGENCY_USERS',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
    createdBy: systemUserId,
    updatedBy: systemUserId,
    roleIds: [],
    groupIds: [],
    ...overrides,
  };
}

describe('PgInvitationRepo', async () => {
  let db: Kysely<IdentityDatabase>;
  let invitationRepo: PgInvitationRepo;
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
      plugins: [new CamelCasePlugin()],
    });
    invitationRepo = new PgInvitationRepo(db);

    // Set up required test data
    await setupTestData();
  });

  async function setupTestData(): Promise<void> {
    // Insert tenant
    await db
      .insertInto('identity.tenants')
      .values({
        id: tenantId.attributes.value,
        name: 'Test Tenant',
        contactEmail: 'tenant@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Insert module
    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Test Module',
        description: 'A test module',
        isActive: true,
        createdBy: systemUserId.attributes.value,
        updatedBy: systemUserId.attributes.value,
      })
      .execute();

    // Insert tenant_modules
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

  async function createTestRoles(): Promise<{ roleId1: string; roleId2: string }> {
    const roleId1 = new UUID().attributes.value;
    const roleId2 = new UUID().attributes.value;

    await db
      .insertInto('identity.roles')
      .values([
        {
          id: roleId1,
          name: 'Test Role 1',
          description: 'Test role 1 description',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: roleId2,
          name: 'Test Role 2',
          description: 'Test role 2 description',
          moduleId: moduleId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
      ])
      .execute();

    return { roleId1, roleId2 };
  }

  async function createTestGroups(): Promise<{ groupId1: string; groupId2: string }> {
    const groupId1 = new UUID().attributes.value;
    const groupId2 = new UUID().attributes.value;

    await db
      .insertInto('identity.groups')
      .values([
        {
          id: groupId1,
          name: 'Test Group 1',
          description: 'Test group 1 description',
          tenantId: tenantId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
        {
          id: groupId2,
          name: 'Test Group 2',
          description: 'Test group 2 description',
          tenantId: tenantId.attributes.value,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        },
      ])
      .execute();

    return { groupId1, groupId2 };
  }

  describe('createInvitation', () => {
    it('should create invitation with minimal data', async () => {
      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        purpose: undefined,
        roleIds: undefined,
        groupIds: undefined,
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.tenantId).toBe(tenantId.attributes.value);
      expect(result.purpose).toBeNull();
      expect(result.token).toBe(invitationData.token);
      expect(result.targetAudience).toBe(invitationData.targetAudience);
      expect(result.expiresAt).toEqual(invitationData.expiresAt);
      expect(result.revokedAt).toBeNull();
      expect(result.revokedBy).toBeNull();
      expect(result.lastUsedAt).toBeNull();
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.createdBy).toBe(systemUserId.attributes.value);
      expect(result.updatedBy).toBe(systemUserId.attributes.value);
      expect(result.isDeleted).toBe(false);
      expect(result.roleIds).toEqual([]);
      expect(result.groupIds).toEqual([]);
    });

    it('should create invitation with purpose', async () => {
      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        purpose: 'Welcome new team members',
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result.purpose).toBe('Welcome new team members');
    });

    it('should create invitation with roles', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result.roleIds).toEqual([new UUID(roleId1), new UUID(roleId2)]);
      expect(result.groupIds).toEqual([]);

      // Verify roles were inserted in the junction table
      const roleAssociations = await db
        .selectFrom('identity.invitation_roles')
        .where('invitationLinkId', '=', result.id)
        .selectAll()
        .execute();

      expect(roleAssociations).toHaveLength(2);
      expect(roleAssociations.map(r => r.roleId)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
    });

    it('should create invitation with groups', async () => {
      const { groupId1, groupId2 } = await createTestGroups();
      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result.groupIds).toEqual([new UUID(groupId1), new UUID(groupId2)]);
      expect(result.roleIds).toEqual([]);

      // Verify groups were inserted in the junction table
      const groupAssociations = await db
        .selectFrom('identity.invitation_groups')
        .where('invitationLinkId', '=', result.id)
        .selectAll()
        .execute();

      expect(groupAssociations).toHaveLength(2);
      expect(groupAssociations.map(g => g.groupId)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
    });

    it('should create invitation with both roles and groups', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const { groupId1, groupId2 } = await createTestGroups();

      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result.roleIds).toEqual([new UUID(roleId1), new UUID(roleId2)]);
      expect(result.groupIds).toEqual([new UUID(groupId1), new UUID(groupId2)]);
    });

    it('should handle different target audiences', async () => {
      const audiences: InvitationTargetAudience[] = [
        'MY_AGENCY_USERS',
        'EXTERNAL_INTERRA_USERS',
        'ANY_AUTHENTICATED_USER',
      ];

      for (const audience of audiences) {
        const invitationData = createMockInvitationData({
          tenantId: tenantId,
          targetAudience: audience,
          token: `test-token-${audience.toLowerCase()}`,
        });

        const result = await invitationRepo.createInvitation(invitationData);
        expect(result.targetAudience).toBe(audience);
      }
    });

    it('should handle transaction rollback on error', async () => {
      const invitationData = createMockInvitationData({
        tenantId: tenantId,
        roleIds: [new UUID('00000000-0000-0000-0000-000000000000')], // This should cause a foreign key error
      });

      await expect(invitationRepo.createInvitation(invitationData)).rejects.toThrow();

      // Verify no invitation was created
      const invitations = await db
        .selectFrom('identity.invitations')
        .where('token', '=', invitationData.token)
        .selectAll()
        .execute();

      expect(invitations).toHaveLength(0);
    });
  });

  describe('getInvitationByToken', () => {
    it('should return invitation by token', async () => {
      // Create invitation directly in database
      const invitationId = new UUID().attributes.value;
      const token = 'test-token-get-by-token';

      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationByToken(token);

      expect(result).not.toBeNull();
      expect(result!.id).toBe(invitationId);
      expect(result!.token).toBe(token);
      expect(result!.purpose).toBe('Test purpose');
      expect(result!.targetAudience).toBe('MY_AGENCY_USERS');
      expect(result!.isDeleted).toBe(false);
    });

    it('should return null for non-existent token', async () => {
      const result = await invitationRepo.getInvitationByToken('non-existent-token');
      expect(result).toBeNull();
    });

    it('should return null for deleted invitation', async () => {
      const invitationId = new UUID().attributes.value;
      const token = 'test-token-deleted';

      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true, // Mark as deleted
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationByToken(token);
      expect(result).toBeNull();
    });

    it('should include role and group associations', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      const invitationId = new UUID().attributes.value;
      const token = 'test-token-with-associations';

      // Create invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Add role association
      await db
        .insertInto('identity.invitation_roles')
        .values({
          invitationLinkId: invitationId,
          roleId: roleId1,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Add group association
      await db
        .insertInto('identity.invitation_groups')
        .values({
          invitationLinkId: invitationId,
          groupId: groupId1,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationByToken(token);

      expect(result).not.toBeNull();
      expect(result!.roleIds).toEqual([new UUID(roleId1)]);
      expect(result!.groupIds).toEqual([new UUID(groupId1)]);
    });
  });

  describe('getInvitationById', () => {
    it('should return invitation by id', async () => {
      const invitationId = new UUID();
      const token = 'test-token-get-by-id';

      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose by id',
          token,
          targetAudience: 'EXTERNAL_INTERRA_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationById(invitationId);

      expect(result).not.toBeNull();
      expect(result!.id).toBe(invitationId.attributes.value);
      expect(result!.purpose).toBe('Test purpose by id');
      expect(result!.targetAudience).toBe('EXTERNAL_INTERRA_USERS');
    });

    it('should return null for non-existent id', async () => {
      const nonExistentId = new UUID();
      const result = await invitationRepo.getInvitationById(nonExistentId);
      expect(result).toBeNull();
    });

    it('should return null for deleted invitation', async () => {
      const invitationId = new UUID();

      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token: 'test-token',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationById(invitationId);
      expect(result).toBeNull();
    });
  });

  describe('revokeInvitation', () => {
    it('should revoke invitation successfully', async () => {
      const invitationId = new UUID();
      const revokedBy = new UUID();
      const token = 'test-token-revoke';

      // Create invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.revokeInvitation(invitationId, revokedBy);

      expect(result).toBeDefined();
      expect(result.id).toBe(invitationId.attributes.value);
      expect(result.revokedAt).toBeInstanceOf(Date);
      expect(result.revokedBy).toBe(revokedBy.attributes.value);
      expect(result.updatedBy).toBe(revokedBy.attributes.value);
    });

    it('should throw error when invitation not found', async () => {
      const nonExistentId = new UUID();
      const revokedBy = new UUID();

      await expect(invitationRepo.revokeInvitation(nonExistentId, revokedBy)).rejects.toThrow();
    });

    it('should throw error when trying to revoke deleted invitation', async () => {
      const invitationId = new UUID();
      const revokedBy = new UUID();

      // Create deleted invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token: 'test-token',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await expect(invitationRepo.revokeInvitation(invitationId, revokedBy)).rejects.toThrow();
    });
  });

  describe('updateLastUsed', () => {
    it('should update lastUsedAt timestamp', async () => {
      const invitationId = new UUID();
      const token = 'test-token-last-used';

      // Create invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const beforeUpdate = new Date();
      await invitationRepo.updateLastUsed(invitationId);

      // Verify the timestamp was updated
      const result = await db
        .selectFrom('identity.invitations')
        .where('id', '=', invitationId.attributes.value)
        .select('lastUsedAt')
        .executeTakeFirstOrThrow();

      expect(result.lastUsedAt).not.toBeNull();
      expect(result.lastUsedAt!.getTime()).toBeGreaterThanOrEqual(beforeUpdate.getTime());
    });

    it('should not throw error for non-existent invitation', async () => {
      const nonExistentId = new UUID();

      // Should not throw, just silently do nothing
      await expect(invitationRepo.updateLastUsed(nonExistentId)).resolves.not.toThrow();
    });

    it('should not update deleted invitations', async () => {
      const invitationId = new UUID();

      // Create deleted invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Test purpose',
          token: 'test-token',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await invitationRepo.updateLastUsed(invitationId);

      // Verify lastUsedAt was not updated
      const result = await db
        .selectFrom('identity.invitations')
        .where('id', '=', invitationId.attributes.value)
        .select('lastUsedAt')
        .executeTakeFirstOrThrow();

      expect(result.lastUsedAt).toBeNull();
    });
  });
});
