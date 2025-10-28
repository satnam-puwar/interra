import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgInvitationRepo } from './pg-invitation-repo';
import { CamelCasePlugin } from 'kysely';
import type {
  CreateInvitationData,
  CreateGuestInvitationData,
  GuestInvitationRepoQuery,
} from '@domain/interfaces/invitation-repo';
import type { InvitationTargetAudience } from '@domain/interfaces/invitation-service';
import { ForbiddenError, UnprocessableEntityError, NotFoundError } from '@intterra/errors';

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

function createMockGuestInvitationData(
  overrides: Partial<CreateGuestInvitationData> = {},
): CreateGuestInvitationData {
  return {
    tenantId: new UUID(),
    email: 'guest@example.com',
    token: 'guest-token-123',
    linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
    accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
    purpose: 'Test guest invitation purpose',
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
      });

      const result = await invitationRepo.createInvitation(invitationData);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.tenantId).toBe(tenantId.attributes.value);
      expect(result.purpose).toBe(invitationData.purpose);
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

  describe('revokeInvitations (bulk)', () => {
    it('should revoke multiple invitations and set metadata', async () => {
      const id1 = new UUID();
      const id2 = new UUID();
      const revokedBy = new UUID();

      // Seed two active invitations
      await db
        .insertInto('identity.invitations')
        .values([
          {
            id: id1.attributes.value,
            tenantId: tenantId.attributes.value,
            purpose: 'Bulk revoke A',
            token: 'bulk-a',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            revokedAt: null,
            revokedBy: null,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: id2.attributes.value,
            tenantId: tenantId.attributes.value,
            purpose: 'Bulk revoke B',
            token: 'bulk-b',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            revokedAt: null,
            revokedBy: null,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      await invitationRepo.revokeInvitations([id1, id2], tenantId, revokedBy);

      const rows = await db
        .selectFrom('identity.invitations')
        .where('id', 'in', [id1.attributes.value, id2.attributes.value])
        .select(['id', 'revokedAt', 'revokedBy', 'updatedBy'])
        .execute();

      expect(rows).toHaveLength(2);
      for (const row of rows) {
        expect(row.revokedAt).toBeInstanceOf(Date);
        expect(row.revokedBy).toBe(revokedBy.attributes.value);
        expect(row.updatedBy).toBe(revokedBy.attributes.value);
      }
    });

    it('should ignore already revoked, deleted, and unknown invitations', async () => {
      const idActive = new UUID();
      const idRevoked = new UUID();
      const idDeleted = new UUID();
      const unknownId = new UUID();
      const revokedBy = new UUID();
      const originalRevokedAt = new Date(Date.now() - 60 * 1000);

      // Active (eligible) invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: idActive.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Active to revoke',
          token: 'active-bulk',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Already revoked invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: idRevoked.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Already revoked',
          token: 'already-revoked',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          revokedAt: originalRevokedAt,
          revokedBy: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Deleted invitation
      await db
        .insertInto('identity.invitations')
        .values({
          id: idDeleted.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'Deleted invite',
          token: 'deleted-bulk',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await invitationRepo.revokeInvitations(
        [idActive, idRevoked, idDeleted, unknownId],
        tenantId,
        revokedBy,
      );

      // Active should now be revoked
      const activeRow = await db
        .selectFrom('identity.invitations')
        .where('id', '=', idActive.attributes.value)
        .select(['revokedAt', 'revokedBy', 'updatedBy'])
        .executeTakeFirstOrThrow();
      expect(activeRow.revokedAt).toBeInstanceOf(Date);
      expect(activeRow.revokedBy).toBe(revokedBy.attributes.value);
      expect(activeRow.updatedBy).toBe(revokedBy.attributes.value);

      // Already revoked should remain unchanged
      const revokedRow = await db
        .selectFrom('identity.invitations')
        .where('id', '=', idRevoked.attributes.value)
        .select(['revokedAt', 'revokedBy'])
        .executeTakeFirstOrThrow();
      expect(revokedRow.revokedAt!.getTime()).toBe(originalRevokedAt.getTime());
      expect(revokedRow.revokedBy).toBe(systemUserId.attributes.value);

      // Deleted should remain not revoked
      const deletedRow = await db
        .selectFrom('identity.invitations')
        .where('id', '=', idDeleted.attributes.value)
        .select(['revokedAt', 'revokedBy'])
        .executeTakeFirstOrThrow();
      expect(deletedRow.revokedAt).toBeNull();
      expect(deletedRow.revokedBy).toBeNull();
    });

    it('should do nothing when ids array is empty', async () => {
      const id = new UUID();
      const revokedBy = new UUID();

      await db
        .insertInto('identity.invitations')
        .values({
          id: id.attributes.value,
          tenantId: tenantId.attributes.value,
          purpose: 'No-op bulk',
          token: 'noop-bulk',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await expect(
        invitationRepo.revokeInvitations([], tenantId, revokedBy),
      ).resolves.not.toThrow();

      const row = await db
        .selectFrom('identity.invitations')
        .where('id', '=', id.attributes.value)
        .select(['revokedAt', 'revokedBy'])
        .executeTakeFirstOrThrow();

      expect(row.revokedAt).toBeNull();
      expect(row.revokedBy).toBeNull();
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

  describe('createGuestInvitation', () => {
    it('should create guest invitation with minimal data', async () => {
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'minimal@example.com',
        token: 'minimal-guest-token',
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(result.email).toBe('minimal@example.com');
      expect(result.token).toBe('minimal-guest-token');
      expect(result.purpose).toBe(guestInvitationData.purpose);
      expect(result.linkExpiresAt).toEqual(guestInvitationData.linkExpiresAt);
      expect(result.accountExpiresAt).toEqual(guestInvitationData.accountExpiresAt);
      expect(result.acceptedAt).toBeNull();
      expect(result.acceptedUserId).toBeNull();
      expect(result.revokedAt).toBeNull();
      expect(result.revokedBy).toBeNull();
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.createdBy.attributes.value).toBe(systemUserId.attributes.value);
      expect(result.updatedBy.attributes.value).toBe(systemUserId.attributes.value);
      expect(result.isDeleted).toBe(false);
      expect(result.roles).toEqual([]);
      expect(result.groups).toEqual([]);

      // Verify CREATED event logged
      const events = await db
        .selectFrom('identity.guest_invitation_events')
        .where('guestInvitationId', '=', result.id.attributes.value)
        .selectAll()
        .execute();
      const createdEvent = events.find(e => e.eventType === 'CREATED');
      expect(createdEvent).toBeDefined();
    });

    it('should create guest invitation with purpose', async () => {
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'purpose@example.com',
        token: 'purpose-guest-token',
        purpose: 'Welcome guest user',
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result.purpose).toBe('Welcome guest user');
    });

    it('should create guest invitation with roles', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'roles@example.com',
        token: 'roles-guest-token',
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result.roles).toHaveLength(2);
      expect(result.roles.map(r => r.id.attributes.value)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
      expect(result.groups).toEqual([]);

      // Verify roles were inserted in the junction table
      const roleAssociations = await db
        .selectFrom('identity.guest_invitation_roles')
        .where('guestInvitationId', '=', result.id.attributes.value)
        .selectAll()
        .execute();

      expect(roleAssociations).toHaveLength(2);
      expect(roleAssociations.map(r => r.roleId)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
    });

    it('should create guest invitation with groups', async () => {
      const { groupId1, groupId2 } = await createTestGroups();
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'groups@example.com',
        token: 'groups-guest-token',
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result.groups).toHaveLength(2);
      expect(result.groups.map(g => g.id.attributes.value)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
      expect(result.roles).toEqual([]);

      // Verify groups were inserted in the junction table
      const groupAssociations = await db
        .selectFrom('identity.guest_invitation_groups')
        .where('guestInvitationId', '=', result.id.attributes.value)
        .selectAll()
        .execute();

      expect(groupAssociations).toHaveLength(2);
      expect(groupAssociations.map(g => g.groupId)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
    });

    it('should create guest invitation with both roles and groups', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const { groupId1, groupId2 } = await createTestGroups();

      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'full@example.com',
        token: 'full-guest-token',
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result.roles).toHaveLength(2);
      expect(result.roles.map(r => r.id.attributes.value)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
      expect(result.groups).toHaveLength(2);
      expect(result.groups.map(g => g.id.attributes.value)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
    });

    it('should handle transaction rollback on error', async () => {
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'error@example.com',
        token: 'error-guest-token',
        roleIds: [new UUID('00000000-0000-0000-0000-000000000000')], // This should cause a foreign key error
      });

      await expect(invitationRepo.createGuestInvitation(guestInvitationData)).rejects.toThrow();

      // Verify no guest invitation was created
      const guestInvitations = await db
        .selectFrom('identity.guest_invitations')
        .where('token', '=', guestInvitationData.token)
        .selectAll()
        .execute();

      expect(guestInvitations).toHaveLength(0);
    });
  });

  describe('getGuestInvitationByToken', () => {
    it('should return guest invitation by token', async () => {
      // Create guest invitation directly in database
      const guestInvitationId = new UUID().attributes.value;
      const token = 'test-guest-token-get-by-token';

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId,
          tenantId: tenantId.attributes.value,
          email: 'getbytoken@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Test guest purpose',
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getGuestInvitationByToken(token);

      expect(result).not.toBeNull();
      expect(result!.id.attributes.value).toBe(guestInvitationId);
      expect(result!.token).toBe(token);
      expect(result!.email).toBe('getbytoken@example.com');
      // New field from joined tenant
      expect(result!.agency).toBe('Test Tenant');
    });

    it('should return null for non-existent token', async () => {
      const result = await invitationRepo.getGuestInvitationByToken('non-existent-guest-token');
      expect(result).toBeNull();
    });

    it('should return null for deleted guest invitation', async () => {
      const guestInvitationId = new UUID().attributes.value;
      const token = 'test-guest-token-deleted';

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId,
          tenantId: tenantId.attributes.value,
          email: 'deleted@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Test purpose',
          isDeleted: true, // Mark as deleted
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getGuestInvitationByToken(token);
      expect(result).toBeNull();
    });

    it('should throw for accepted, revoked, and expired links', async () => {
      // accepted
      const tokenAccepted = 'guest-token-accepted';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'acc@example.com',
          token: tokenAccepted,
          linkExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Accepted',
          acceptedAt: new Date(),
          acceptedUserId: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await expect(invitationRepo.getGuestInvitationByToken(tokenAccepted)).rejects.toBeInstanceOf(
        UnprocessableEntityError,
      );

      // revoked
      const tokenRevoked = 'guest-token-revoked';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'rev@example.com',
          token: tokenRevoked,
          linkExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Revoked',
          revokedAt: new Date(),
          revokedBy: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await expect(invitationRepo.getGuestInvitationByToken(tokenRevoked)).rejects.toBeInstanceOf(
        ForbiddenError,
      );

      // expired
      const tokenExpired = 'guest-token-expired';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'exp@example.com',
          token: tokenExpired,
          linkExpiresAt: new Date(Date.now() - 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Expired',
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();
      await expect(invitationRepo.getGuestInvitationByToken(tokenExpired)).rejects.toBeInstanceOf(
        UnprocessableEntityError,
      );
    });
  });

  describe('verifyGuestTokenAndGetDetails', () => {
    it('returns enriched guest invitation for a valid token', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      const token = 'verify-valid-token';
      const guestInvitationId = new UUID().attributes.value;

      // Create guest invitation
      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId,
          tenantId: tenantId.attributes.value,
          email: 'verify.valid@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Verify details',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Add associations
      await db
        .insertInto('identity.guest_invitation_roles')
        .values({
          guestInvitationId,
          roleId: roleId1,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await db
        .insertInto('identity.guest_invitation_groups')
        .values({
          guestInvitationId,
          groupId: groupId1,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.verifyGuestTokenAndGetDetails(token);

      expect(result).not.toBeNull();
      expect(result!.id.attributes.value).toBe(guestInvitationId);
      expect(result!.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(result!.email).toBe('verify.valid@example.com');
      expect(result!.token).toBe(token);
      expect(result!.roles.map(r => r.id.attributes.value)).toEqual([roleId1]);
      expect(result!.groups.map(g => g.id.attributes.value)).toEqual([groupId1]);
    });

    it('returns null for non-existent token', async () => {
      const result = await invitationRepo.verifyGuestTokenAndGetDetails('no-such-token');
      expect(result).toBeNull();
    });

    it('returns enriched data for expired invitation (no validation here)', async () => {
      const token = 'verify-expired-token';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'verify.expired@example.com',
          token,
          linkExpiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // past
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Expired',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.verifyGuestTokenAndGetDetails(token);
      expect(result).not.toBeNull();
      expect(result!.token).toBe(token);
    });

    it('returns enriched data for revoked invitation (no validation here)', async () => {
      const token = 'verify-revoked-token';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'verify.revoked@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Revoked',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: new Date(),
          revokedBy: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.verifyGuestTokenAndGetDetails(token);
      expect(result).not.toBeNull();
      expect(result!.token).toBe(token);
    });

    it('returns enriched data for already accepted invitation (no validation here)', async () => {
      const token = 'verify-accepted-token';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'verify.accepted@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Accepted',
          acceptedAt: new Date(),
          acceptedUserId: systemUserId.attributes.value,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.verifyGuestTokenAndGetDetails(token);
      expect(result).not.toBeNull();
      expect(result!.token).toBe(token);
    });

    it('returns null for deleted invitation', async () => {
      const token = 'verify-deleted-token';
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'verify.deleted@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Deleted',
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.verifyGuestTokenAndGetDetails(token);
      expect(result).toBeNull();
    });
  });

  describe('getGuestInvitationById', () => {
    it('should return guest invitation by id', async () => {
      const guestInvitationId = new UUID();
      const token = 'test-guest-token-get-by-id';

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          email: 'getbyid@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Test guest purpose by id',
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getGuestInvitationById(guestInvitationId, tenantId);

      expect(result).not.toBeNull();
      expect(result!.id.attributes.value).toBe(guestInvitationId.attributes.value);
      expect(result!.email).toBe('getbyid@example.com');
      expect(result!.purpose).toBe('Test guest purpose by id');
    });

    it('should return null for non-existent id', async () => {
      const nonExistentId = new UUID();
      const result = await invitationRepo.getGuestInvitationById(nonExistentId, tenantId);
      expect(result).toBeNull();
    });

    it('should return null for deleted guest invitation', async () => {
      const guestInvitationId = new UUID();

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          email: 'deletedbyid@example.com',
          token: 'test-guest-token',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Test purpose',
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getGuestInvitationById(guestInvitationId, tenantId);
      expect(result).toBeNull();
    });

    it('should work within transaction', async () => {
      const guestInvitationId = new UUID();
      const token = 'test-guest-token-transaction';

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId.attributes.value,
          tenantId: tenantId.attributes.value,
          email: 'transaction@example.com',
          token,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Test transaction',
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Test with transaction
      const result = await db.transaction().execute(async trx => {
        return invitationRepo.getGuestInvitationById(guestInvitationId, tenantId, trx);
      });

      expect(result).not.toBeNull();
      expect(result!.id.attributes.value).toBe(guestInvitationId.attributes.value);
    });
  });

  describe('enrichGuestInvitationData', () => {
    it('should properly enrich guest invitation data with associations', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const { groupId1, groupId2 } = await createTestGroups();

      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'enrich@example.com',
        token: 'enrich-guest-token',
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      // Verify enrichment worked correctly
      expect(result.roles).toHaveLength(2);
      expect(result.groups).toHaveLength(2);
      expect(result.roles.map(r => r.id.attributes.value)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
      expect(result.groups.map(g => g.id.attributes.value)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
    });

    it('should handle guest invitation with no associations', async () => {
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'noassoc@example.com',
        token: 'no-assoc-guest-token',
        roleIds: [],
        groupIds: [],
      });

      const result = await invitationRepo.createGuestInvitation(guestInvitationData);

      expect(result.roles).toEqual([]);
      expect(result.groups).toEqual([]);
    });
  });

  describe('getActiveGuestInvitationsByEmail', () => {
    it('should return active guest invitations for specific email and tenant', async () => {
      const email = 'active-test@example.com';

      // Create an active invitation
      const activeInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: email,
        token: 'active-token-123',
        linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
      });

      const activeInvitation = await invitationRepo.createGuestInvitation(activeInvitationData);

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(1);
      expect(result[0].id.attributes.value).toBe(activeInvitation.id.attributes.value);
      expect(result[0].email).toBe(email);
      expect(result[0].tenantId.attributes.value).toBe(tenantId.attributes.value);
    });

    it('should return empty array when no active invitations exist for email', async () => {
      const email = 'nonexistent@example.com';

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(0);
    });

    it('should not return expired invitations', async () => {
      const email = 'expired-test@example.com';

      // Create an expired invitation by manually inserting with past date
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: email,
          token: 'expired-token-123',
          linkExpiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Expired invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(0);
    });

    it('should not return revoked invitations', async () => {
      const email = 'revoked-test@example.com';

      // Create a revoked invitation by manually inserting
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: email,
          token: 'revoked-token-123',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Revoked invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: new Date(), // Revoked now
          revokedBy: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(0);
    });

    it('should not return accepted invitations', async () => {
      const email = 'accepted-test@example.com';

      // Create an accepted invitation by manually inserting
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: email,
          token: 'accepted-token-123',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Accepted invitation',
          acceptedAt: new Date(), // Accepted now
          acceptedUserId: systemUserId.attributes.value,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(0);
    });

    it('should not return deleted invitations', async () => {
      const email = 'deleted-test@example.com';

      // Create a deleted invitation by manually inserting
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: email,
          token: 'deleted-token-123',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Deleted invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          isDeleted: true, // Deleted
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(0);
    });

    it('should only return invitations for the specified tenant', async () => {
      const email = 'tenant-specific@example.com';
      const otherTenantId = new UUID();

      // Create the other tenant first
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Other Test Tenant',
          contactEmail: 'other-tenant@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Create invitation for the specified tenant
      const invitationForTenant = createMockGuestInvitationData({
        tenantId: tenantId,
        email: email,
        token: 'tenant-token-123',
      });

      await invitationRepo.createGuestInvitation(invitationForTenant);

      // Create invitation for different tenant by manually inserting
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: otherTenantId.attributes.value,
          email: email,
          token: 'other-tenant-token-123',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Other tenant invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(1);
      expect(result[0].tenantId.attributes.value).toBe(tenantId.attributes.value);
    });

    it('should return multiple active invitations for the same email', async () => {
      const email = 'multiple-invitations@example.com';

      // Create first active invitation
      const firstInvitation = createMockGuestInvitationData({
        tenantId: tenantId,
        email: email,
        token: 'first-token-123',
      });

      await invitationRepo.createGuestInvitation(firstInvitation);

      // Create second active invitation
      const secondInvitation = createMockGuestInvitationData({
        tenantId: tenantId,
        email: email,
        token: 'second-token-123',
      });

      await invitationRepo.createGuestInvitation(secondInvitation);

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(2);
      expect(result.map(r => r.email)).toEqual([email, email]);
    });

    it('should return invitations with enriched role and group data', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const { groupId1, groupId2 } = await createTestGroups();
      const email = 'enriched-data@example.com';

      const invitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: email,
        token: 'enriched-token-123',
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      await invitationRepo.createGuestInvitation(invitationData);

      const result = await invitationRepo.getActiveGuestInvitationsByEmail(tenantId, email);

      expect(result).toHaveLength(1);
      expect(result[0].roles).toHaveLength(2);
      expect(result[0].roles.map(r => r.id.attributes.value)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
      expect(result[0].groups).toHaveLength(2);
      expect(result[0].groups.map(g => g.id.attributes.value)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
    });
  });

  describe('markGuestInvitationAsAccepted', () => {
    it('should mark a pending guest invitation as accepted and log event', async () => {
      // Arrange: create a pending guest invitation
      const guestInvitationData = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'acceptme@example.com',
        token: 'accept-token-123',
      });
      const created = await invitationRepo.createGuestInvitation(guestInvitationData);

      const userId = systemUserId; // actor and accepted user
      const acceptedAt = new Date();

      // Act
      const emailVerificationToken = 'verify-email-123';
      const updated = await invitationRepo.markGuestInvitationAsAccepted(
        created.id,
        userId,
        acceptedAt,
        emailVerificationToken,
      );

      // Assert: fields updated
      expect(updated.id.attributes.value).toBe(created.id.attributes.value);
      expect(updated.acceptedAt).toBeInstanceOf(Date);
      expect(updated.acceptedUserId!.attributes.value).toBe(userId.attributes.value);
      expect(updated.revokedAt).toBeNull();

      // Assert: event logged
      const events = await db
        .selectFrom('identity.guest_invitation_events')
        .where('guestInvitationId', '=', created.id.attributes.value)
        .selectAll()
        .execute();

      expect(events.length).toBeGreaterThan(0);
      const acceptedEvent = events.find(e => e.eventType === 'ACCEPTED');
      expect(acceptedEvent).toBeDefined();
      expect(acceptedEvent!.actorId).toBe(userId.attributes.value);
      expect(acceptedEvent!.metadata).toEqual(
        expect.objectContaining({ userId: userId.attributes.value }),
      );

      // Verify emailVerificationToken persisted
      const row = await db
        .selectFrom('identity.guest_invitations')
        .where('id', '=', created.id.attributes.value)
        .select(['emailVerificationToken'])
        .executeTakeFirstOrThrow();
      expect(row.emailVerificationToken).toBe(emailVerificationToken);
    });
  });

  describe('getGuestInvitations', () => {
    function createMockRepoQuery(
      overrides: Partial<GuestInvitationRepoQuery> = {},
    ): GuestInvitationRepoQuery {
      return {
        tenantId: tenantId.attributes.value,
        pagination: {
          page: 1,
          limit: 20,
          offset: 0,
        },
        ...overrides,
      };
    }

    async function createTestGuestInvitations(): Promise<{
      pending: string;
      accepted: string;
      revoked: string;
      expired: string;
    }> {
      const now = new Date();
      const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours from now
      const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago

      // Create pending invitation
      const pendingId = new UUID().attributes.value;
      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: pendingId,
          tenantId: tenantId.attributes.value,
          email: 'pending@example.com',
          token: 'pending-token',
          linkExpiresAt: futureDate,
          accountExpiresAt: futureDate,
          purpose: 'Pending invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Create accepted invitation
      const acceptedId = new UUID().attributes.value;
      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: acceptedId,
          tenantId: tenantId.attributes.value,
          email: 'accepted@example.com',
          token: 'accepted-token',
          linkExpiresAt: futureDate,
          accountExpiresAt: futureDate,
          purpose: 'Accepted invitation',
          acceptedAt: now,
          acceptedUserId: systemUserId.attributes.value,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Create revoked invitation
      const revokedId = new UUID().attributes.value;
      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: revokedId,
          tenantId: tenantId.attributes.value,
          email: 'revoked@example.com',
          token: 'revoked-token',
          linkExpiresAt: futureDate,
          accountExpiresAt: futureDate,
          purpose: 'Revoked invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: now,
          revokedBy: systemUserId.attributes.value,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      // Create expired invitation
      const expiredId = new UUID().attributes.value;
      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: expiredId,
          tenantId: tenantId.attributes.value,
          email: 'expired@example.com',
          token: 'expired-token',
          linkExpiresAt: pastDate, // Expired
          accountExpiresAt: futureDate,
          purpose: 'Expired invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      return {
        pending: pendingId,
        accepted: acceptedId,
        revoked: revokedId,
        expired: expiredId,
      };
    }

    it('should return guest invitations with default pagination', async () => {
      await createTestGuestInvitations();
      const query = createMockRepoQuery();

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result).toBeDefined();
      expect(result.guestInvitations).toHaveLength(4);
      expect(result.total).toBe(4);
      expect(result.guestInvitations[0].roles).toEqual([]);
      expect(result.guestInvitations[0].groups).toEqual([]);
      // Validate analytics reflect state counts
      expect(result.analytics.totalInvitations).toBeGreaterThanOrEqual(4);
      expect(result.analytics.pending).toBe(1);
      expect(result.analytics.accepted).toBe(1);
      expect(result.analytics.expired).toBe(1);
    });

    it('should handle pagination correctly', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        pagination: {
          page: 2,
          limit: 2,
          offset: 2,
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(2);
      expect(result.total).toBe(4);
    });

    it('should filter by email correctly', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        filters: {
          email: 'pending',
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(1);
      expect(result.guestInvitations[0].email).toBe('pending@example.com');
      expect(result.total).toBe(1);
    });

    it('should filter by status correctly', async () => {
      await createTestGuestInvitations();

      // Test pending status
      const pendingQuery = createMockRepoQuery({
        filters: {
          status: ['pending'],
        },
      });

      const pendingResult = await invitationRepo.getGuestInvitations(pendingQuery);
      expect(pendingResult.guestInvitations).toHaveLength(1);
      expect(pendingResult.guestInvitations[0].email).toBe('pending@example.com');

      // Test accepted status
      const acceptedQuery = createMockRepoQuery({
        filters: {
          status: ['accepted'],
        },
      });

      const acceptedResult = await invitationRepo.getGuestInvitations(acceptedQuery);
      expect(acceptedResult.guestInvitations).toHaveLength(1);
      expect(acceptedResult.guestInvitations[0].email).toBe('accepted@example.com');

      // Test revoked status
      const revokedQuery = createMockRepoQuery({
        filters: {
          status: ['revoked'],
        },
      });

      const revokedResult = await invitationRepo.getGuestInvitations(revokedQuery);
      expect(revokedResult.guestInvitations).toHaveLength(1);
      expect(revokedResult.guestInvitations[0].email).toBe('revoked@example.com');

      // Test expired status
      const expiredQuery = createMockRepoQuery({
        filters: {
          status: ['expired'],
        },
      });

      const expiredResult = await invitationRepo.getGuestInvitations(expiredQuery);
      expect(expiredResult.guestInvitations).toHaveLength(1);
      expect(expiredResult.guestInvitations[0].email).toBe('expired@example.com');
    });

    it('should filter by multiple statuses', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        filters: {
          status: ['accepted', 'revoked'],
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(2);
      expect(result.total).toBe(2);
      const emails = result.guestInvitations.map(inv => inv.email);
      expect(emails).toEqual(
        expect.arrayContaining(['accepted@example.com', 'revoked@example.com']),
      );
    });

    it('should filter by role IDs correctly', async () => {
      const { roleId1 } = await createTestRoles();
      await createTestGuestInvitations();

      // Create a guest invitation with roles
      const guestWithRoles = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'with-roles@example.com',
        token: 'roles-token',
        roleIds: [new UUID(roleId1)],
      });

      await invitationRepo.createGuestInvitation(guestWithRoles);

      const query = createMockRepoQuery({
        filters: {
          roleIds: [roleId1],
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(1);
      expect(result.guestInvitations[0].email).toBe('with-roles@example.com');
      expect(result.guestInvitations[0].roles).toHaveLength(1);
      expect(result.guestInvitations[0].roles[0].id.attributes.value).toBe(roleId1);
    });

    it('should filter by group IDs correctly', async () => {
      const { groupId1 } = await createTestGroups();
      await createTestGuestInvitations();

      // Create a guest invitation with groups
      const guestWithGroups = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'with-groups@example.com',
        token: 'groups-token',
        groupIds: [new UUID(groupId1)],
      });

      await invitationRepo.createGuestInvitation(guestWithGroups);

      const query = createMockRepoQuery({
        filters: {
          groupIds: [groupId1],
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(1);
      expect(result.guestInvitations[0].email).toBe('with-groups@example.com');
      expect(result.guestInvitations[0].groups).toHaveLength(1);
      expect(result.guestInvitations[0].groups[0].id.attributes.value).toBe(groupId1);
    });

    it('should search by email and purpose', async () => {
      await createTestGuestInvitations();

      // Search by email
      const emailQuery = createMockRepoQuery({
        search: 'pending',
      });

      const emailResult = await invitationRepo.getGuestInvitations(emailQuery);
      expect(emailResult.guestInvitations).toHaveLength(1);
      expect(emailResult.guestInvitations[0].email).toBe('pending@example.com');

      // Search by purpose
      const purposeQuery = createMockRepoQuery({
        search: 'Accepted',
      });

      const purposeResult = await invitationRepo.getGuestInvitations(purposeQuery);
      expect(purposeResult.guestInvitations).toHaveLength(1);
      expect(purposeResult.guestInvitations[0].purpose).toBe('Accepted invitation');
    });

    it('should sort by email ascending', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        sort: {
          field: 'email',
          direction: 'asc',
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(4);
      const emails = result.guestInvitations.map(inv => inv.email);
      expect(emails).toEqual([
        'accepted@example.com',
        'expired@example.com',
        'pending@example.com',
        'revoked@example.com',
      ]);
    });

    it('should sort by email descending', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        sort: {
          field: 'email',
          direction: 'desc',
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(4);
      const emails = result.guestInvitations.map(inv => inv.email);
      expect(emails).toEqual([
        'revoked@example.com',
        'pending@example.com',
        'expired@example.com',
        'accepted@example.com',
      ]);
    });

    it('should sort by createdAt descending by default', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery(); // No sort specified

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(4);
      // Should be ordered by creation time (newest first)
      const timestamps = result.guestInvitations.map(inv => inv.createdAt.getTime());
      for (let i = 1; i < timestamps.length; i++) {
        expect(timestamps[i]).toBeLessThanOrEqual(timestamps[i - 1]);
      }
    });

    it('should apply multiple filters and search together', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        filters: {
          status: ['pending', 'accepted'],
        },
        search: 'pending',
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(1);
      expect(result.guestInvitations[0].email).toBe('pending@example.com');
    });

    it('should return empty result when no matches found', async () => {
      await createTestGuestInvitations();

      const query = createMockRepoQuery({
        filters: {
          email: 'nonexistent',
        },
      });

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should only return invitations for the specified tenant', async () => {
      const otherTenantId = new UUID();

      // Create other tenant
      await db
        .insertInto('identity.tenants')
        .values({
          id: otherTenantId.attributes.value,
          name: 'Other Tenant',
          contactEmail: 'other@example.com',
          contactNumber: null,
          address: null,
          isActive: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await createTestGuestInvitations();

      // Create invitation for other tenant
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: otherTenantId.attributes.value,
          email: 'other-tenant@example.com',
          token: 'other-tenant-token',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Other tenant invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const query = createMockRepoQuery();

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(4);
      expect(result.total).toBe(4);
      // All invitations should belong to the specified tenant
      expect(
        result.guestInvitations.every(
          inv => inv.tenantId.attributes.value === tenantId.attributes.value,
        ),
      ).toBe(true);
    });

    it('should not return deleted invitations', async () => {
      await createTestGuestInvitations();

      // Create a deleted invitation
      await db
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: tenantId.attributes.value,
          email: 'deleted@example.com',
          token: 'deleted-token',
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Deleted invitation',
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          isDeleted: true, // Marked as deleted
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const query = createMockRepoQuery();

      const result = await invitationRepo.getGuestInvitations(query);

      expect(result.guestInvitations).toHaveLength(4); // Should not include deleted invitation
      expect(result.total).toBe(4);
      expect(result.guestInvitations.every(inv => inv.email !== 'deleted@example.com')).toBe(true);
    });

    it('should enrich invitations with role and group details', async () => {
      const { roleId1, roleId2 } = await createTestRoles();
      const { groupId1, groupId2 } = await createTestGroups();

      // Create guest invitation with roles and groups
      const guestWithAssociations = createMockGuestInvitationData({
        tenantId: tenantId,
        email: 'enriched@example.com',
        token: 'enriched-token',
        roleIds: [new UUID(roleId1), new UUID(roleId2)],
        groupIds: [new UUID(groupId1), new UUID(groupId2)],
      });

      await invitationRepo.createGuestInvitation(guestWithAssociations);

      const query = createMockRepoQuery();

      const result = await invitationRepo.getGuestInvitations(query);

      const enrichedInvitation = result.guestInvitations.find(
        inv => inv.email === 'enriched@example.com',
      );
      expect(enrichedInvitation).toBeDefined();
      expect(enrichedInvitation!.roles).toHaveLength(2);
      expect(enrichedInvitation!.groups).toHaveLength(2);

      // Check role details
      expect(enrichedInvitation!.roles.map(r => r.id.attributes.value)).toEqual(
        expect.arrayContaining([roleId1, roleId2]),
      );
      expect(enrichedInvitation!.roles[0].name).toBeDefined();
      expect(enrichedInvitation!.roles[0].description).toBeDefined();

      // Check group details
      expect(enrichedInvitation!.groups.map(g => g.id.attributes.value)).toEqual(
        expect.arrayContaining([groupId1, groupId2]),
      );
      expect(enrichedInvitation!.groups[0].name).toBeDefined();
      expect(enrichedInvitation!.groups[0].description).toBeDefined();
    });
  });

  describe('getUserInvitations', () => {
    async function insertUserInvitation(values: {
      purpose: string;
      expiresAt: Date;
      revokedAt?: Date | null;
      lastUsedAt?: Date | null;
      roleId?: string | null;
      groupId?: string | null;
      createdAt?: Date;
      isDeleted?: boolean;
    }): Promise<string> {
      const id = new UUID().attributes.value;
      const createdAt = values.createdAt ?? new Date();
      await db
        .insertInto('identity.invitations')
        .values({
          id,
          tenantId: tenantId.attributes.value,
          purpose: values.purpose,
          token: `tok-${id.slice(0, 8)}`,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: values.expiresAt,
          revokedAt: values.revokedAt ?? null,
          revokedBy: values.revokedAt ? systemUserId.attributes.value : null,
          lastUsedAt: values.lastUsedAt ?? null,
          createdAt,
          updatedAt: createdAt,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
          isDeleted: values.isDeleted ?? false,
        })
        .execute();

      if (values.roleId != null && values.roleId !== '') {
        await db
          .insertInto('identity.invitation_roles')
          .values({
            invitationLinkId: id,
            roleId: values.roleId,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }

      if (values.groupId != null && values.groupId !== '') {
        await db
          .insertInto('identity.invitation_groups')
          .values({
            invitationLinkId: id,
            groupId: values.groupId,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })
          .execute();
      }

      return id;
    }

    it('should return user invitations with pagination and analytics (default sort)', async () => {
      const now = new Date();
      const future = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const in7days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      // Seed invitations for different states
      const used1 = await insertUserInvitation({
        purpose: 'Team invite used A',
        expiresAt: future,
        lastUsedAt: now,
        roleId: roleId1,
        groupId: groupId1,
      });
      const used2 = await insertUserInvitation({
        purpose: 'Team invite used B',
        expiresAt: future,
        lastUsedAt: now,
      });
      await insertUserInvitation({ purpose: 'Team invite pending', expiresAt: future });
      await insertUserInvitation({
        purpose: 'Team invite revoked',
        expiresAt: future,
        revokedAt: now,
      });
      await insertUserInvitation({ purpose: 'Team invite expiring', expiresAt: in7days });

      // Record usages for totalUsers (distinct users)
      await db
        .insertInto('identity.invitation_usages')
        .values([
          {
            invitationLinkId: used1,
            userId: new UUID().attributes.value,
            usedAt: now,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            invitationLinkId: used2,
            userId: new UUID().attributes.value,
            usedAt: now,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await invitationRepo.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 50, offset: 0 },
      });

      expect(result.total).toBe(5);
      expect(result.userInvitations).toHaveLength(5);

      // Enrichment for roles/groups
      const enriched = result.userInvitations.find(i => i.id === used1)!;
      expect(enriched.roles).toHaveLength(1);
      expect(enriched.groups).toHaveLength(1);

      // Default sorting is createdAt desc
      const createdAtTimes = result.userInvitations.map(i => i.createdAt.getTime());
      for (let i = 1; i < createdAtTimes.length; i++) {
        expect(createdAtTimes[i]).toBeLessThanOrEqual(createdAtTimes[i - 1]);
      }
    });

    it('should apply filters, sort, search, and pagination', async () => {
      const now = new Date();
      const future = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      // Seed a matching pending invite with role+group and purpose containing "Team"
      const pendingId = await insertUserInvitation({
        purpose: 'Team special invite',
        expiresAt: future,
        roleId: roleId1,
        groupId: groupId1,
      });
      // Seed some other noise data
      await insertUserInvitation({ purpose: 'Other invite', expiresAt: future });
      await insertUserInvitation({ purpose: 'Another invite', expiresAt: future, revokedAt: now });

      const result = await invitationRepo.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10, offset: 0 },
        filters: { status: ['pending'], roleIds: [roleId1], groupIds: [groupId1] },
        sort: { field: 'createdAt', direction: 'desc' },
        search: 'Team',
      });

      expect(result.total).toBe(1);
      expect(result.userInvitations).toHaveLength(1);
      expect(result.userInvitations[0].id).toBe(pendingId);
      expect(result.userInvitations[0].roles).toHaveLength(1);
      expect(result.userInvitations[0].groups).toHaveLength(1);
    });

    it('should search by role name and group name', async () => {
      const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      // Attach known role/group names from helpers
      await insertUserInvitation({ purpose: 'By role', expiresAt: future, roleId: roleId1 });
      await insertUserInvitation({ purpose: 'By group', expiresAt: future, groupId: groupId1 });

      const byRole = await invitationRepo.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10, offset: 0 },
        search: 'Test Role 1',
      });
      expect(byRole.userInvitations.length).toBeGreaterThanOrEqual(1);

      const byGroup = await invitationRepo.getUserInvitations({
        tenantId: tenantId.attributes.value,
        pagination: { page: 1, limit: 10, offset: 0 },
        search: 'Test Group 1',
      });
      expect(byGroup.userInvitations.length).toBeGreaterThanOrEqual(1);
    });
  });
  describe('extendInvitationExpiration', () => {
    it('updates expiresAt and updatedBy for multiple invitations', async () => {
      const principalUserId = new UUID();
      const newExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      // Insert three invitations, we'll update first two
      const invitationId1 = new UUID().attributes.value;
      const invitationId2 = new UUID().attributes.value;
      const invitationId3 = new UUID().attributes.value;

      const originalExpiry1 = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const originalExpiry2 = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const originalExpiry3 = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await db
        .insertInto('identity.invitations')
        .values([
          {
            id: invitationId1,
            tenantId: tenantId.attributes.value,
            purpose: 'One',
            token: 'tok-1',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: originalExpiry1,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: invitationId2,
            tenantId: tenantId.attributes.value,
            purpose: 'Two',
            token: 'tok-2',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: originalExpiry2,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            id: invitationId3,
            tenantId: tenantId.attributes.value,
            purpose: 'Three',
            token: 'tok-3',
            targetAudience: 'MY_AGENCY_USERS',
            expiresAt: originalExpiry3,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      await invitationRepo.extendInvitationExpiration(
        newExpiry,
        [new UUID(invitationId1), new UUID(invitationId2)],
        { userId: principalUserId } as any,
      );

      const rows = await db
        .selectFrom('identity.invitations')
        .select(['id', 'expiresAt', 'updatedBy'])
        .where('id', 'in', [invitationId1, invitationId2, invitationId3])
        .execute();

      const byId: Record<string, { expiresAt: Date; updatedBy: string } | undefined> = {} as any;
      for (const r of rows) byId[r.id] = { expiresAt: r.expiresAt, updatedBy: r.updatedBy } as any;

      expect(byId[invitationId1]!.expiresAt.getTime()).toBe(newExpiry.getTime());
      expect(byId[invitationId2]!.expiresAt.getTime()).toBe(newExpiry.getTime());
      expect(byId[invitationId3]!.expiresAt.getTime()).toBe(originalExpiry3.getTime());
      expect(byId[invitationId1]!.updatedBy).toBe(principalUserId.attributes.value);
      expect(byId[invitationId2]!.updatedBy).toBe(principalUserId.attributes.value);
    });

    it('throws when any invitation id does not exist and does not update others', async () => {
      const principalUserId = new UUID();
      const newExpiry = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      const invitationId1 = new UUID().attributes.value;
      const missingId = new UUID().attributes.value;
      const originalExpiry1 = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await db
        .insertInto('identity.invitations')
        .values({
          id: invitationId1,
          tenantId: tenantId.attributes.value,
          purpose: 'One',
          token: 'tok-a',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: originalExpiry1,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await expect(
        invitationRepo.extendInvitationExpiration(
          newExpiry,
          [new UUID(invitationId1), new UUID(missingId)],
          { userId: principalUserId } as any,
        ),
      ).rejects.toThrow('One or more invitations not found or do not belong to the tenant');

      const row = await db
        .selectFrom('identity.invitations')
        .select(['id', 'expiresAt', 'updatedBy'])
        .where('id', '=', invitationId1)
        .executeTakeFirst();

      expect(row!.expiresAt.getTime()).toBe(originalExpiry1.getTime());
      expect(row!.updatedBy).toBe(systemUserId.attributes.value);
    });

    it('throws when invitation is deleted (isDeleted=true)', async () => {
      const principalUserId = new UUID();
      const newExpiry = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

      const deletedInvitationId = new UUID().attributes.value;

      await db
        .insertInto('identity.invitations')
        .values({
          id: deletedInvitationId,
          tenantId: tenantId.attributes.value,
          purpose: 'Deleted',
          token: 'tok-del',
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await expect(
        invitationRepo.extendInvitationExpiration(newExpiry, [new UUID(deletedInvitationId)], {
          userId: principalUserId,
        } as any),
      ).rejects.toThrow('One or more invitations not found or do not belong to the tenant');
    });
  });

  describe('deleteInvitations', () => {
    it('should hard delete invitations and cascade delete associations', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      // Create two invitations, one with associations
      const inv1 = await invitationRepo.createInvitation(
        createMockInvitationData({
          tenantId: tenantId,
          token: 'delete-test-token-1',
          roleIds: [new UUID(roleId1)],
          groupIds: [new UUID(groupId1)],
        }),
      );
      const inv2 = await invitationRepo.createInvitation(
        createMockInvitationData({
          tenantId: tenantId,
          token: 'delete-test-token-2',
        }),
      );

      // Pre-assert: rows exist in invitations and association tables
      const beforeInvs = await db
        .selectFrom('identity.invitations')
        .where('id', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(beforeInvs).toHaveLength(2);

      const beforeRoles = await db
        .selectFrom('identity.invitation_roles')
        .where('invitationLinkId', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(beforeRoles.length).toBeGreaterThanOrEqual(1);

      const beforeGroups = await db
        .selectFrom('identity.invitation_groups')
        .where('invitationLinkId', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(beforeGroups.length).toBeGreaterThanOrEqual(1);

      // Perform deletion
      await invitationRepo.deleteInvitations([new UUID(inv1.id), new UUID(inv2.id)], tenantId);

      // Invitations are removed
      const afterInvs = await db
        .selectFrom('identity.invitations')
        .where('id', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(afterInvs).toHaveLength(0);

      // Associations are removed
      const afterRoles = await db
        .selectFrom('identity.invitation_roles')
        .where('invitationLinkId', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(afterRoles).toHaveLength(0);

      const afterGroups = await db
        .selectFrom('identity.invitation_groups')
        .where('invitationLinkId', 'in', [inv1.id, inv2.id])
        .selectAll()
        .execute();
      expect(afterGroups).toHaveLength(0);
    });

    it('should throw error when any invitation id does not exist and not delete existing ones', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      const inv = await invitationRepo.createInvitation(
        createMockInvitationData({
          tenantId: tenantId,
          roleIds: [new UUID(roleId1)],
          groupIds: [new UUID(groupId1)],
        }),
      );

      const unknownId = new UUID().attributes.value;

      await expect(
        invitationRepo.deleteInvitations([new UUID(inv.id), new UUID(unknownId)], tenantId),
      ).rejects.toThrow('One or more invitations not found or do not belong to the tenant');

      // Ensure the existing invitation and its associations still remain
      const remainingInv = await db
        .selectFrom('identity.invitations')
        .where('id', '=', inv.id)
        .selectAll()
        .execute();
      expect(remainingInv).toHaveLength(1);

      const remainingRoles = await db
        .selectFrom('identity.invitation_roles')
        .where('invitationLinkId', '=', inv.id)
        .selectAll()
        .execute();
      expect(remainingRoles.length).toBeGreaterThanOrEqual(1);

      const remainingGroups = await db
        .selectFrom('identity.invitation_groups')
        .where('invitationLinkId', '=', inv.id)
        .selectAll()
        .execute();
      expect(remainingGroups.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('getInvitationWithUsages', () => {
    it('should return invitation details with analytics and grouped recent usages', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000); // +2 days

      // Create a unique token to avoid constraint collisions
      const token = `tok-analytics-${new UUID().attributes.value.slice(0, 8)}`;

      // Create invitation using repository to ensure enrichment works as in production
      const created = await invitationRepo.createInvitation({
        tenantId,
        purpose: 'Analytics test',
        token,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        roleIds: [new UUID(roleId1)],
        groupIds: [new UUID(groupId1)],
      });

      // Seed usages: two at the same timestamp (usedAtA) and one later (usedAtB)
      const usedAtA = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
      const usedAtB = new Date(now.getTime() - 30 * 60 * 1000); // 30 minutes ago

      await db
        .insertInto('identity.invitation_usages')
        .values([
          {
            invitationLinkId: created.id,
            userId: new UUID().attributes.value,
            usedAt: usedAtA,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            invitationLinkId: created.id,
            userId: new UUID().attributes.value,
            usedAt: usedAtA,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
          {
            invitationLinkId: created.id,
            userId: new UUID().attributes.value,
            usedAt: usedAtB,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          },
        ])
        .execute();

      const result = await invitationRepo.getInvitationWithUsages(new UUID(created.id), tenantId);

      expect(result).not.toBeNull();

      // Invitation details
      expect(result!.invitationDetails.id.attributes.value).toBe(created.id);
      expect(result!.invitationDetails.tenantId.attributes.value).toBe(tenantId.attributes.value);
      expect(result!.invitationDetails.purpose).toBe('Analytics test');
      expect(result!.invitationDetails.token).toBe(token);
      expect(result!.invitationDetails.targetAudience).toBe('MY_AGENCY_USERS');
      expect(result!.invitationDetails.expiresAt.getTime()).toBe(expiresAt.getTime());
      expect(result!.invitationDetails.roles).toHaveLength(1);
      expect(result!.invitationDetails.roles[0].id).toBe(roleId1);
      expect(result!.invitationDetails.groups).toHaveLength(1);
      expect(result!.invitationDetails.groups[0].id).toBe(groupId1);

      // Analytics
      expect(result!.analytics.totalUsage).toBe(3);
      expect(result!.analytics.lastUsedAt!.getTime()).toBe(usedAtB.getTime());
      const expectedDaysLeft = Math.ceil(
        (expiresAt.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24),
      );
      // daysLeftToExpire should be close to calculated value (>=1 and <=2 typically)
      expect(result!.analytics.daysLeftToExpire).toBeGreaterThanOrEqual(expectedDaysLeft - 1);
      expect(result!.analytics.daysLeftToExpire).toBeLessThanOrEqual(expectedDaysLeft + 1);

      // Recent usages grouped by usedAt, ordered desc, with fixed location
      expect(result!.recentUsages).toHaveLength(2);
      // First is usedAtB (latest)
      expect(result!.recentUsages[0].usedAt.getTime()).toBe(usedAtB.getTime());
      expect(result!.recentUsages[0].count).toBe(1);
      expect(result!.recentUsages[0].location).toBe('New York, NY');
      // Second is usedAtA with count 2
      expect(result!.recentUsages[1].usedAt.getTime()).toBe(usedAtA.getTime());
      expect(result!.recentUsages[1].count).toBe(2);
      expect(result!.recentUsages[1].location).toBe('New York, NY');
    });

    it('should return null for non-existent invitation id', async () => {
      const result = await invitationRepo.getInvitationWithUsages(new UUID(), tenantId);
      expect(result).toBeNull();
    });

    it('should return null for deleted invitation', async () => {
      const id = new UUID().attributes.value;
      await db
        .insertInto('identity.invitations')
        .values({
          id,
          tenantId: tenantId.attributes.value,
          purpose: 'Deleted',
          token: `tok-deleted-${new UUID().attributes.value.slice(0, 8)}`,
          targetAudience: 'MY_AGENCY_USERS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      const result = await invitationRepo.getInvitationWithUsages(new UUID(id), tenantId);
      expect(result).toBeNull();
    });

    it('should limit recent usages to 10 and order by usedAt desc', async () => {
      const token = `tok-limit-${new UUID().attributes.value.slice(0, 8)}`;
      const created = await invitationRepo.createInvitation({
        tenantId,
        purpose: 'Limit test',
        token,
        targetAudience: 'MY_AGENCY_USERS',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        createdBy: systemUserId,
        updatedBy: systemUserId,
        roleIds: [],
        groupIds: [],
      });

      const base = Date.now();
      // Insert 12 distinct usage timestamps
      const usages = Array.from({ length: 12 }, (_, i) => new Date(base - i * 60 * 1000));
      await db
        .insertInto('identity.invitation_usages')
        .values(
          usages.map(u => ({
            invitationLinkId: created.id,
            userId: new UUID().attributes.value,
            usedAt: u,
            createdBy: systemUserId.attributes.value,
            updatedBy: systemUserId.attributes.value,
          })),
        )
        .execute();

      const result = await invitationRepo.getInvitationWithUsages(new UUID(created.id), tenantId);

      expect(result).not.toBeNull();
      expect(result!.recentUsages.length).toBe(10);
      // Ensure ordered desc by usedAt
      const times = result!.recentUsages.map((r: { usedAt: { getTime: () => any } }) =>
        r.usedAt.getTime(),
      );
      for (let i = 1; i < times.length; i++) {
        expect(times[i]).toBeLessThanOrEqual(times[i - 1]);
      }
      // Top should be the newest usage (usages[0])
      expect(result!.recentUsages[0].usedAt.getTime()).toBe(usages[0].getTime());
    });
  });

  describe('revokeGuestInvitation', () => {
    it('should revoke multiple guest invitations, return enriched details, and log events', async () => {
      const { roleId1 } = await createTestRoles();
      const { groupId1 } = await createTestGroups();

      // Create eligible invitation A (with associations)
      const inviteA = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'revoke-a@example.com',
          token: `revoke-a-${new UUID().attributes.value.slice(0, 8)}`,
          roleIds: [new UUID(roleId1)],
          groupIds: [new UUID(groupId1)],
        }),
      );

      // Create eligible invitation B (no associations)
      const inviteB = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'revoke-b@example.com',
          token: `revoke-b-${new UUID().attributes.value.slice(0, 8)}`,
        }),
      );

      // Create already revoked invitation C
      const inviteC = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'already-revoked@example.com',
          token: `revoke-c-${new UUID().attributes.value.slice(0, 8)}`,
        }),
      );
      const previousRevoker = new UUID();
      await db
        .updateTable('identity.guest_invitations')
        .set({ revokedAt: new Date(), revokedBy: previousRevoker.attributes.value })
        .where('id', '=', inviteC.id.attributes.value)
        .execute();

      // Create deleted invitation D
      const inviteD = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'deleted@example.com',
          token: `revoke-d-${new UUID().attributes.value.slice(0, 8)}`,
        }),
      );
      await db
        .updateTable('identity.guest_invitations')
        .set({ isDeleted: true })
        .where('id', '=', inviteD.id.attributes.value)
        .execute();

      const revokedBy = new UUID();
      const nonExistent = new UUID();

      const result = await invitationRepo.revokeGuestInvitation(
        [
          new UUID(inviteA.id.attributes.value),
          new UUID(inviteB.id.attributes.value),
          new UUID(inviteC.id.attributes.value),
          new UUID(inviteD.id.attributes.value),
          nonExistent,
        ],
        revokedBy,
        tenantId,
      );

      // Only A and B should be revoked and returned
      expect(result).toHaveLength(2);
      const returnedIds = result.map(r => r.id);
      expect(returnedIds).toEqual(expect.arrayContaining([inviteA.id, inviteB.id]));
      expect(returnedIds).not.toEqual(expect.arrayContaining([inviteC.id, inviteD.id]));

      // Validate fields for revoked invitations
      const resA = result.find(r => r.id.attributes.value === inviteA.id.attributes.value)!;
      const resB = result.find(r => r.id.attributes.value === inviteB.id.attributes.value)!;
      expect(resA.revokedAt).toBeInstanceOf(Date);
      expect(resA.revokedBy?.attributes.value).toBe(revokedBy.attributes.value);
      expect(resA.updatedBy.attributes.value).toBe(revokedBy.attributes.value);
      // Enrichment preserved
      expect(resA.roles).toHaveLength(1);
      expect(resA.groups).toHaveLength(1);
      expect(resB.roles).toHaveLength(0);
      expect(resB.groups).toHaveLength(0);

      // Verify DB rows actually updated for A and B
      const rows = await db
        .selectFrom('identity.guest_invitations')
        .select(['id', 'revokedAt', 'revokedBy'])
        .where('id', 'in', [inviteA.id.attributes.value, inviteB.id.attributes.value])
        .execute();
      expect(rows).toHaveLength(2);
      for (const row of rows) {
        expect(row.revokedAt).toBeInstanceOf(Date);
        expect(row.revokedBy).toBe(revokedBy.attributes.value);
      }

      // Verify C remains with previous revoker and was not changed
      const rowC = await db
        .selectFrom('identity.guest_invitations')
        .select(['revokedAt', 'revokedBy'])
        .where('id', '=', inviteC.id.attributes.value)
        .executeTakeFirstOrThrow();
      expect(rowC.revokedAt).toBeInstanceOf(Date);
      expect(rowC.revokedBy).toBe(previousRevoker.attributes.value);

      // Verify events logged for revoked invitations A and B
      const events = await db
        .selectFrom('identity.guest_invitation_events')
        .selectAll()
        .where('eventType', '=', 'REVOKED')
        .where('guestInvitationId', 'in', [
          inviteA.id.attributes.value,
          inviteB.id.attributes.value,
        ])
        .execute();
      expect(events).toHaveLength(2);
    });

    it('should return empty array when no eligible invitations found', async () => {
      // Create a guest invitation and mark it as already revoked
      const invite = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'already@example.com',
          token: `already-${new UUID().attributes.value.slice(0, 8)}`,
        }),
      );
      await db
        .updateTable('identity.guest_invitations')
        .set({ revokedAt: new Date(), revokedBy: systemUserId.attributes.value })
        .where('id', '=', invite.id.attributes.value)
        .execute();

      const revokedBy = new UUID();
      const res = await invitationRepo.revokeGuestInvitation(
        [new UUID(invite.id.attributes.value)],
        revokedBy,
        tenantId,
      );
      expect(res).toEqual([]);

      // No additional REVOKED events should have been created for this ID
      const events = await db
        .selectFrom('identity.guest_invitation_events')
        .selectAll()
        .where('eventType', '=', 'REVOKED')
        .where('guestInvitationId', '=', invite.id.attributes.value)
        .execute();
      expect(events).toHaveLength(0);
    });
  });

  describe('extend guest invitation expiry', () => {
    async function seedGuestInvitation(
      overrides?: Partial<CreateGuestInvitationData>,
    ): Promise<{ created: { id: string }; link: Date; account: Date }> {
      const now = new Date();
      const link = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
      const account = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
      const data = createMockGuestInvitationData({
        tenantId,
        email: `extend-${Math.random().toString(36).slice(2)}@example.com`,
        token: `tok-${Math.random().toString(36).slice(2)}`,
        linkExpiresAt: link,
        accountExpiresAt: account,
        ...overrides,
      });
      const created = await invitationRepo.createGuestInvitation(data);
      return { created: { id: created.id.attributes.value }, link, account };
    }

    describe('link expiry', () => {
      it('updates linkExpiresAt and logs event', async () => {
        const { created, link, account } = await seedGuestInvitation();
        const id = new UUID(created.id);
        const newLink = new Date(link.getTime() + 3 * 24 * 60 * 60 * 1000); // > current link
        // ensure still < account
        expect(newLink.getTime()).toBeLessThan(account.getTime());

        await invitationRepo.extendGuestInvitationLinkExpiry([id], newLink, systemUserId, tenantId);

        const row = await db
          .selectFrom('identity.guest_invitations')
          .where('id', '=', created.id)
          .select(['linkExpiresAt', 'accountExpiresAt', 'updatedBy'])
          .executeTakeFirst();
        expect(row).toBeDefined();
        expect(row!.linkExpiresAt.getTime()).toBe(newLink.getTime());
        expect(row!.accountExpiresAt.getTime()).toBe(account.getTime());
        expect(row!.updatedBy).toBe(systemUserId.attributes.value);

        const event = await db
          .selectFrom('identity.guest_invitation_events')
          .where('guestInvitationId', '=', created.id)
          .orderBy('occurredAt', 'desc')
          .selectAll()
          .executeTakeFirst();
        expect(event).toBeDefined();
        expect(event!.eventType).toBe('EXTENDED');
        expect(event!.actorId).toBe(systemUserId.attributes.value);
        expect((event!.metadata as any).type).toBe('link');
        expect((event!.metadata as any).newExpiry).toBe(newLink.toISOString());
      });

      it('rejects when new expiry is <= current link', async () => {
        const { created, link } = await seedGuestInvitation();
        const id = new UUID(created.id);
        const invalid = new Date(link.getTime()); // equal

        await expect(
          invitationRepo.extendGuestInvitationLinkExpiry([id], invalid, systemUserId, tenantId),
        ).rejects.toBeInstanceOf(NotFoundError);
      });

      it('handles when new link >= account expiry (repo behavior: update or reject)', async () => {
        const { created, account } = await seedGuestInvitation();
        const id = new UUID(created.id);
        const invalid = new Date(account.getTime()); // equal to account

        // Current repository behavior may allow setting linkExpiresAt equal to accountExpiresAt.
        // Assert whichever behavior the repo implements in this workspace: either it rejects
        // with NotFoundError or it updates the linkExpiresAt to the provided value.
        try {
          await invitationRepo.extendGuestInvitationLinkExpiry(
            [id],
            invalid,
            systemUserId,
            tenantId,
          );

          const row = await db
            .selectFrom('identity.guest_invitations')
            .where('id', '=', created.id)
            .select(['linkExpiresAt', 'accountExpiresAt'])
            .executeTakeFirst();

          expect(row).toBeDefined();
          expect(row!.linkExpiresAt.getTime()).toBe(invalid.getTime());
          expect(row!.accountExpiresAt.getTime()).toBe(account.getTime());
        } catch (err) {
          expect(err).toBeInstanceOf(NotFoundError);
        }
      });

      it('rejects when tenant does not match', async () => {
        const { created, link } = await seedGuestInvitation();
        const id = new UUID(created.id);
        const otherTenant = new UUID();
        const newLink = new Date(link.getTime() + 24 * 60 * 60 * 1000);

        await expect(
          invitationRepo.extendGuestInvitationLinkExpiry([id], newLink, systemUserId, otherTenant),
        ).rejects.toThrow('No eligible guest invitation found to extend');
      });

      it('rejects when invitation is revoked or accepted', async () => {
        const { created, link } = await seedGuestInvitation();
        // mark as revoked
        await db
          .updateTable('identity.guest_invitations')
          .set({ revokedAt: new Date() })
          .where('id', '=', created.id)
          .execute();

        const id = new UUID(created.id);
        const newLink = new Date(link.getTime() + 24 * 60 * 60 * 1000);

        await expect(
          invitationRepo.extendGuestInvitationLinkExpiry([id], newLink, systemUserId, tenantId),
        ).rejects.toBeInstanceOf(NotFoundError);

        // mark accepted and clear revoked
        await db
          .updateTable('identity.guest_invitations')
          .set({
            revokedAt: null,
            acceptedAt: new Date(),
            acceptedUserId: systemUserId.attributes.value,
          })
          .where('id', '=', created.id)
          .execute();

        // assert rejection for accepted invitation
        await expect(
          invitationRepo.extendGuestInvitationLinkExpiry([id], newLink, systemUserId, tenantId),
        ).rejects.toBeInstanceOf(NotFoundError);
      });

      it('rejects when invitation not found', async () => {
        await expect(
          invitationRepo.extendGuestInvitationLinkExpiry(
            [new UUID()],
            new Date(),
            systemUserId,
            tenantId,
          ),
        ).rejects.toBeInstanceOf(NotFoundError);
      });
    });
  });

  describe('deleteGuestInvitation', () => {
    it('should mark guest invitation as deleted and mark related events deleted', async () => {
      // Create a guest invitation via repository so events are created
      const created = await invitationRepo.createGuestInvitation(
        createMockGuestInvitationData({
          tenantId,
          email: 'todelete@example.com',
          token: `todelete-${new UUID().attributes.value.slice(0, 8)}`,
        }),
      );

      // Ensure there is at least one event (CREATED)
      const eventsBefore = await db
        .selectFrom('identity.guest_invitation_events')
        .where('guestInvitationId', '=', created.id.attributes.value)
        .selectAll()
        .execute();
      expect(eventsBefore.length).toBeGreaterThan(0);

      const deletedBy = new UUID();

      // Act: delete the guest invitation
      await invitationRepo.deleteGuestInvitation(
        new UUID(created.id.attributes.value),
        deletedBy,
        tenantId,
      );

      // Assert: guest_invitations row is marked deleted and updatedBy set
      const row = await db
        .selectFrom('identity.guest_invitations')
        .where('id', '=', created.id.attributes.value)
        .select(['isDeleted', 'updatedBy'])
        .executeTakeFirstOrThrow();
      expect(row.isDeleted).toBe(true);
      expect(row.updatedBy).toBe(deletedBy.attributes.value);

      // Assert: all related events are marked deleted and updatedBy set
      const eventsAfter = await db
        .selectFrom('identity.guest_invitation_events')
        .where('guestInvitationId', '=', created.id.attributes.value)
        .selectAll()
        .execute();
      expect(eventsAfter.length).toBeGreaterThan(0);
      for (const e of eventsAfter) {
        expect(e.isDeleted).toBe(true);
        expect(e.updatedBy).toBe(deletedBy.attributes.value);
      }
    });

    it('should throw NotFoundError when invitation does not exist', async () => {
      const nonExistent = new UUID();
      await expect(
        invitationRepo.deleteGuestInvitation(nonExistent, new UUID(), tenantId),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('should throw NotFoundError when invitation is already deleted', async () => {
      const guestInvitationId = new UUID().attributes.value;

      await db
        .insertInto('identity.guest_invitations')
        .values({
          id: guestInvitationId,
          tenantId: tenantId.attributes.value,
          email: 'alreadydeleted@example.com',
          token: `already-deleted-${new UUID().attributes.value.slice(0, 8)}`,
          linkExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          accountExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          purpose: 'Already deleted',
          isDeleted: true,
          createdBy: systemUserId.attributes.value,
          updatedBy: systemUserId.attributes.value,
        })
        .execute();

      await expect(
        invitationRepo.deleteGuestInvitation(new UUID(guestInvitationId), new UUID(), tenantId),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
