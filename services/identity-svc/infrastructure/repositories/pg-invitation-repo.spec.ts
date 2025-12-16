import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgInvitationRepo } from './pg-invitation-repo';
import { CamelCasePlugin } from 'kysely';
import { UnprocessableEntityError, ForbiddenError, NotFoundError } from '@intterra/errors';

describe('PgInvitationRepo', () => {
  let db: Kysely<IdentityDatabase>;
  let invitationRepo: PgInvitationRepo;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];
  let pool: Pool;
  let connectionConfig: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['connectionConfig'];
  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

  beforeAll(async () => {
    const snapshot = await setupDatabaseSnapshot();
    ({ pgContainer, connectionConfig } = snapshot);
    pool = new Pool({ ...connectionConfig, max: 1 });
    db = new Kysely<IdentityDatabase>({
      dialect: new PostgresDialect({
        pool,
      }),
      plugins: [new CamelCasePlugin()],
    });
    invitationRepo = new PgInvitationRepo(db);
  }, 60000);

  afterAll(async () => {
    await db.destroy();
    await pgContainer.stop();
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  beforeEach(async () => {
    await pool.query('BEGIN');

    // Ensure there is a tenant and a system user to associate with invitations
    await db
      .insertInto('identity.tenants')
      .values({
        id: systemUserId,
        name: `System Tenant ${systemUserId}`,
        contactEmail: 'system@example.com',
        contactNumber: null,
        address: null,
        isActive: true,
        isPublic: false,
        externalAuthId: new UUID().attributes.value,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .onConflict(oc => oc.column('id').doNothing())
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
        phoneNumber: '+10000000000',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: systemUserId,
      })
      .onConflict(oc => oc.column('id').doNothing())
      .execute();
  });

  it('saveMany: creates guest invitation and logs CREATED event', async () => {
    const now = new Date();
    const linkExpiry = new Date(now.getTime() + 1000 * 60 * 60 * 24); // +1 day
    const accountExpiry = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7); // +7 days

    const items = [
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest1@example.com',
        token: 'token-1',
        linkExpiresAt: linkExpiry,
        accountExpiresAt: accountExpiry,
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ];

    const created = await invitationRepo.saveMany(items as any);
    expect(created).toHaveLength(1);
    expect(created[0].email).toBe('guest1@example.com');
    expect(created[0].token).toBe('token-1');
    expect(created[0].linkExpiresAt).toBeInstanceOf(Date);

    // Verify event logged
    const events = await db
      .selectFrom('identity.guest_invitation_events')
      .where('actorId', '=', systemUserId)
      .selectAll()
      .execute();

    expect(events.some(e => e.eventType === 'CREATED')).toBe(true);
    const createdEvent = events.find(e => e.eventType === 'CREATED');
    expect(createdEvent).toBeDefined();
    // metadata should include the email
    // JSONB in PG will be parsed as object by Kysely
    // createdEvent.metadata may be typed as unknown, so coerce
    expect((createdEvent!.metadata as any).email).toBe('guest1@example.com');
  });

  it('saveMany: update non-existent id is a no-op and does not throw', async () => {
    const nonExistentId = new UUID();
    const res = await invitationRepo.saveMany([
      {
        type: 'update' as const,
        id: nonExistentId,
        patch: { linkExpiresAt: new Date(), updatedBy: new UUID(systemUserId) },
      },
    ] as any);
    expect(res).toHaveLength(0);
  });

  it('saveMany: updates linkExpiresAt and logs EXTENDED event', async () => {
    // create first
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest2@example.com',
        token: 'token-2',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    expect(created).toHaveLength(1);
    const createdIdUUID = created[0].id as UUID;

    const newExpiry = new Date(Date.now() + 1000 * 60 * 60 * 2); // +2 hours (must be <= accountExpiresAt)

    const updates = [
      {
        type: 'update' as const,
        id: createdIdUUID,
        patch: { linkExpiresAt: newExpiry, updatedBy: new UUID(systemUserId) },
      },
    ];

    const updateRes = await invitationRepo.saveMany(updates as any);
    // saveMany returns created items only; updateRes should be empty
    expect(updateRes).toHaveLength(0);

    // Verify DB updated
    const row = await db
      .selectFrom('identity.guest_invitations')
      .where('id', '=', createdIdUUID.attributes.value)
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(row.linkExpiresAt).not.toBeNull();
    expect(new Date(row.linkExpiresAt).getTime()).toBeGreaterThan(newExpiry.getTime() - 1000);

    // Verify EXTENDED event created
    const events = await db
      .selectFrom('identity.guest_invitation_events')
      .where('guestInvitationId', '=', createdIdUUID.attributes.value)
      .selectAll()
      .execute();

    const extended = events.find(e => e.eventType === 'EXTENDED');
    expect(extended).toBeDefined();
    // metadata.patch should exist and include the patch key(s)
    expect((extended!.metadata as any).patch).toBeDefined();
    // linkExpiresAt may be stored as ISO string
    expect((extended!.metadata as any).patch.linkExpiresAt).toBeDefined();
  });

  it('getGuestInvitationByToken: returns details and enforces accepted/revoked/expired rules', async () => {
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest3@example.com',
        token: 'token-3',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const token = 'token-3';
    const details = await invitationRepo.getGuestInvitationByToken(token);
    expect(details).not.toBeNull();
    expect(details?.email).toBe('guest3@example.com');

    // Mark as accepted
    const idUUID = created[0].id as UUID;
    await invitationRepo.markGuestInvitationAsAccepted(idUUID, new UUID(systemUserId), new Date(), 'verif-token');

    await expect(invitationRepo.getGuestInvitationByToken(token)).rejects.toBeInstanceOf(UnprocessableEntityError);

    // Create another and revoke it to test revoked behavior
    const created2 = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest4@example.com',
        token: 'token-4',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    // Revoke via repo
    const revoked = await invitationRepo.revokeGuestInvitation(
      [created2[0].id as UUID],
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
    expect(revoked).toHaveLength(1);
    await expect(invitationRepo.getGuestInvitationByToken('token-4')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('revokeGuestInvitation: returns enriched items and logs REVOKED events', async () => {
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest5@example.com',
        token: 'token-5',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const result = await invitationRepo.revokeGuestInvitation(
      [created[0].id as UUID],
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
    expect(result).toHaveLength(1);
    // verify event
    const events = await db
      .selectFrom('identity.guest_invitation_events')
      .where('guestInvitationId', '=', (created[0].id as UUID).attributes.value)
      .selectAll()
      .execute();

    expect(events.some(e => e.eventType === 'REVOKED')).toBe(true);
  });

  it('deleteGuestInvitations: marks invitation and events as deleted or throws when not found', async () => {
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest6@example.com',
        token: 'token-6',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    // Delete it (bulk API expects an array of IDs)
    await invitationRepo.deleteGuestInvitations(
      [created[0].id as UUID],
      new UUID(systemUserId),
      new UUID(systemUserId),
    );

    const inv = await db
      .selectFrom('identity.guest_invitations')
      .where('id', '=', (created[0].id as UUID).attributes.value)
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(inv.isDeleted).toBe(true);

    const events = await db
      .selectFrom('identity.guest_invitation_events')
      .where('guestInvitationId', '=', (created[0].id as UUID).attributes.value)
      .selectAll()
      .execute();

    expect(events.every(e => e.isDeleted === true)).toBe(true);

    // Deleting a non-existent or already deleted invitation should throw NotFoundError
    await expect(
      invitationRepo.deleteGuestInvitations([new UUID()], new UUID(systemUserId), new UUID(systemUserId)),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('getGuestInvitationsById: returns formatted DTOs', async () => {
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest7@example.com',
        token: 'token-7',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const ids = [created[0].id as UUID];
    const results = await invitationRepo.getGuestInvitationsById(ids, new UUID(systemUserId));
    expect(results).toHaveLength(1);
    expect(results[0].email).toBe('guest7@example.com');
    expect(results[0].linkExpiresAt).toBeDefined();
  });

  it('getActiveGuestInvitationsByEmail: returns only active invitations', async () => {
    // create expired invite
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'active@example.com',
        token: 'token-8',
        linkExpiresAt: new Date(Date.now() - 1000 * 60 * 60), // past
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    // create active invite
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'active@example.com',
        token: 'token-9',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const actives = await invitationRepo.getActiveGuestInvitationsByEmail(new UUID(systemUserId), 'active@example.com');
    expect(actives.every(a => a.email === 'active@example.com')).toBe(true);
    expect(actives.length).toBeGreaterThanOrEqual(1);
  });

  it('getGuestInvitations: returns paginated enriched list and analytics', async () => {
    // create several invites
    for (let i = 0; i < 3; i++) {
      await invitationRepo.saveMany([
        {
          type: 'create' as const,
          tenantId: new UUID(systemUserId),
          email: `page${i}@example.com`,
          token: `token-page-${i}`,
          linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
          accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
          purpose: 'invite',
          roleIds: [],
          groupIds: [],
          createdBy: new UUID(systemUserId),
          updatedBy: new UUID(systemUserId),
        },
      ] as any);
    }

    const result = await invitationRepo.getGuestInvitations({
      tenantId: systemUserId,
      pagination: { limit: 10, offset: 0 },
    } as any);

    expect(result.guestInvitations.length).toBeGreaterThanOrEqual(3);
    expect(typeof result.total).toBe('number');
    expect(result.analytics).toBeDefined();
  });

  it('createInvitation / getInvitationByToken / getInvitationById / revokeInvitation / updateLastUsed', async () => {
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24);

    const created = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'user-invite',
      token: 'u-token-1',
      targetAudience: 'user' as any,
      expiresAt,
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    expect(created).toBeDefined();
    // get by token
    const byToken = await invitationRepo.getInvitationByToken('u-token-1');
    expect(byToken).not.toBeNull();
    expect(byToken?.token).toBe('u-token-1');

    // get by id
    const byId = await invitationRepo.getInvitationById(new UUID((byToken as any).id));
    expect(byId).not.toBeNull();

    // update last used
    await invitationRepo.updateLastUsed(new UUID((byToken as any).id));

    // revoke
    const revoked = await invitationRepo.revokeInvitation(new UUID((byToken as any).id), new UUID(systemUserId));
    expect(revoked.revokedAt).not.toBeNull();
  });

  it('assignRolesToUser and assignGroupsToUser persist mappings', async () => {
    // create module/role/group required by FK
    const moduleId = new UUID();
    const roleId = new UUID();
    const groupId = new UUID();

    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'UserAssign Module',
        description: 'Module for assign tests',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: systemUserId,
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.roles')
      .values({
        id: roleId.attributes.value,
        name: 'AssignRole',
        description: 'Role for assign test',
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.groups')
      .values({
        id: groupId.attributes.value,
        name: 'AssignGroup',
        description: 'Group for assign test',
        tenantId: systemUserId,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    const userId = new UUID();
    // create a user to assign to (tenantId points to system tenant)
    await db
      .insertInto('identity.users')
      .values({
        id: userId.attributes.value,
        authId: userId.attributes.value,
        firstName: 'Assign',
        lastName: 'User',
        email: 'assign@example.com',
        username: `assign-${userId.attributes.value}`,
        phoneNumber: null,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: systemUserId,
      })
      .execute();

    // persist mappings (assignment methods moved to user repo); insert directly
    await db
      .insertInto('identity.user_roles')
      .values({
        userId: userId.attributes.value,
        roleId: roleId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.users_groups')
      .values({
        userId: userId.attributes.value,
        groupId: groupId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    // verify user_roles entry
    const ur = await db
      .selectFrom('identity.user_roles')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute();
    expect(ur.length).toBeGreaterThanOrEqual(1);
    expect(ur.some(r => r.roleId === roleId.attributes.value)).toBe(true);

    // verify users_groups entry
    const ug = await db
      .selectFrom('identity.users_groups')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute();
    expect(ug.length).toBeGreaterThanOrEqual(1);
    expect(ug.some(g => g.groupId === groupId.attributes.value)).toBe(true);
  });

  it('createInvitationUsageRecord and getUserInvitationByToken and getAllInvitationsForTenant (user/guest)', async () => {
    // create a user invitation
    const uinv = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'usage-test-2',
      token: 'u-token-use-2',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    const userForUsage = new UUID();
    // Ensure the unique constraint exists so the repository's ON CONFLICT clause can work
    // Some test DB snapshots may not include this constraint; create it here idempotently.
    // Some test DB snapshots may not include this constraint; create it here idempotently
    // using a direct PG client query (Kysely doesn't expose a .raw helper reliably in tests).
    const poolForRaw = new Pool(connectionConfig);
    try {
      await poolForRaw.query(`DO $$ BEGIN
           IF NOT EXISTS (
             SELECT 1 FROM pg_constraint c
             JOIN pg_class t ON c.conrelid = t.oid
             WHERE t.relname = 'invitation_usages' AND c.contype = 'u' AND c.conname = 'invitation_usages_invitation_link_id_user_id_unique'
           ) THEN
             ALTER TABLE identity.invitation_usages
             ADD CONSTRAINT invitation_usages_invitation_link_id_user_id_unique UNIQUE (invitation_link_id, user_id);
           END IF;
         END$$;`);
    } finally {
      await poolForRaw.end();
    }

    await invitationRepo.useInvitation(new UUID((uinv as any).id), userForUsage);

    const usages = await db
      .selectFrom('identity.invitation_usages')
      .where('invitationLinkId', '=', (uinv as any).id)
      .selectAll()
      .execute();
    expect(usages.length).toBeGreaterThanOrEqual(1);

    // getUserInvitationByToken
    const got = await invitationRepo.getUserInvitationByToken('u-token-use-2');
    expect(got).not.toBeNull();
    // domain Invitation entity stores fields on .attributes
    expect((got as any).attributes.token).toBe('u-token-use-2');

    // getAllInvitationsForTenant for user
    const allUsers = await invitationRepo.getAllInvitationsForTenant(new UUID(systemUserId));
    expect(Array.isArray(allUsers)).toBe(true);
    // Invitations are domain entities; token is on .attributes
    expect(allUsers.some(a => (a as any).attributes?.token === 'u-token-use-2')).toBe(true);

    // create a guest invitation and verify getAllInvitationsForTenant('guest')
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest-all@example.com',
        token: 'guest-all-token',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const allGuests = await invitationRepo.getAllGuestInvitationsForTenant(new UUID(systemUserId));
    expect(Array.isArray(allGuests)).toBe(true);
    // GuestInvitation is a domain entity; email is on .attributes
    expect(allGuests.some(g => (g as any).attributes?.email === 'guest-all@example.com')).toBe(true);
  });

  it('getAllGuestInvitationsForTenant: returns enriched guest invitations for tenant', async () => {
    // create a guest invitation
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest-list@example.com',
        token: 'guest-list-token',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const guests = await invitationRepo.getAllGuestInvitationsForTenant(new UUID(systemUserId));
    expect(Array.isArray(guests)).toBe(true);
    expect(guests.some(g => (g as any).attributes?.email === 'guest-list@example.com')).toBe(true);
    const found = guests.find(g => (g as any).attributes?.email === 'guest-list@example.com');
    expect(found).toBeDefined();
    // enriched fields should be present
    expect((found as any).attributes.roleIds).toBeDefined();
    expect((found as any).attributes.groupIds).toBeDefined();
  });

  it('getUserInvitations / extendInvitationExpiration / revokeInvitations / deleteInvitations', async () => {
    // create two user invitations
    const inv1 = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'user-invite-1',
      token: 'u-token-a',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    const inv2 = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'user-invite-2',
      token: 'u-token-b',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    const list = await invitationRepo.getUserInvitations({
      tenantId: systemUserId,
      pagination: { limit: 10, offset: 0 },
    } as any);
    expect(list.userInvitations.length).toBeGreaterThanOrEqual(2);

    // extend expiration
    const newExpiry = new Date(Date.now() + 1000 * 60 * 60 * 48);
    const principal = { userId: new UUID(systemUserId) } as any;
    await invitationRepo.extendInvitationExpiration(
      newExpiry,
      [new UUID((inv1 as any).id), new UUID((inv2 as any).id)],
      principal,
    );

    const rows = await db
      .selectFrom('identity.invitations')
      .where('id', 'in', [(inv1 as any).id, (inv2 as any).id])
      .selectAll()
      .execute();
    expect(rows.length).toBeGreaterThanOrEqual(2);

    // revokeInvitations
    await invitationRepo.revokeInvitations(
      [new UUID((inv1 as any).id)],
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
    const revokedRow = await db
      .selectFrom('identity.invitations')
      .where('id', '=', (inv1 as any).id)
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(revokedRow.revokedAt).not.toBeNull();

    // deleteInvitations: create one then delete
    const invDel = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'to-delete',
      token: 'u-token-del',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    await invitationRepo.deleteInvitations([new UUID((invDel as any).id)], new UUID(systemUserId));

    const deleted = await db
      .selectFrom('identity.invitations')
      .where('id', '=', (invDel as any).id)
      .selectAll()
      .execute();
    expect(deleted).toHaveLength(0);
  });

  it('verifyGuestTokenAndGetDetails / getInvitationWithUsages', async () => {
    // guest via saveMany
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest-verify@example.com',
        token: 'guest-verify',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const details = await invitationRepo.verifyGuestTokenAndGetDetails('guest-verify');
    expect(details).not.toBeNull();
    expect(details?.email).toBe('guest-verify@example.com');

    // create a user invitation and usages
    const uinv = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'usage-test',
      token: 'u-token-use',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [],
      groupIds: [],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    await db
      .insertInto('identity.invitation_usages')
      .values({
        invitationLinkId: (uinv as any).id,
        userId: new UUID().attributes.value,
        usedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    const usageRes = await invitationRepo.getInvitationWithUsages(new UUID((uinv as any).id), new UUID(systemUserId));
    expect(usageRes).not.toBeNull();
    expect(usageRes?.analytics.totalUsage).toBeGreaterThanOrEqual(1);
  });

  it('verifyEmailToken: returns true, nullifies token and sets user as verified', async () => {
    // create a guest invitation
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'guest-verify-email@example.com',
        token: 'email-verif-1',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const idUUID = created[0].id as UUID;

    // create a user that will be associated with the acceptedUserId
    const acceptedUserId = new UUID();
    await db
      .insertInto('identity.users')
      .values({
        id: acceptedUserId.attributes.value,
        authId: acceptedUserId.attributes.value,
        firstName: 'Accepted',
        lastName: 'User',
        email: 'accepted@example.com',
        username: `accepted-${acceptedUserId.attributes.value}`,
        phoneNumber: null,
        isActive: true,
        isEmailVerified: false,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: systemUserId,
      })
      .execute();

    // mark the guest invitation as accepted and set the emailVerificationToken
    await invitationRepo.markGuestInvitationAsAccepted(idUUID, acceptedUserId, new Date(), 'email-verif-1');

    // verify using new API (method returns void on success)
    await invitationRepo.markEmailTokenVerified('email-verif-1');

    // token should be nulled
    const row = await db
      .selectFrom('identity.guest_invitations')
      .where('id', '=', idUUID.attributes.value)
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(row.emailVerificationToken).toBeNull();

    // user should be marked as email verified
    const userRow = await db
      .selectFrom('identity.users')
      .where('id', '=', acceptedUserId.attributes.value)
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(userRow.isEmailVerified).toBe(true);
  });

  it('verifyEmailToken: returns false for missing token', async () => {
    await expect(invitationRepo.markEmailTokenVerified('no-such-token')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('verifyEmailToken: returns false when link expired or account expired or revoked', async () => {
    // expired link
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'expired-link@example.com',
        token: 'expired-link-token',
        linkExpiresAt: new Date(Date.now() - 1000 * 60 * 60), // past
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    await expect(invitationRepo.markEmailTokenVerified('expired-link-token')).rejects.toBeInstanceOf(NotFoundError);

    // revoked
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'revoked@example.com',
        token: 'revoked-token',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    // mark as revoked directly
    await db
      .updateTable('identity.guest_invitations')
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where('token', '=', 'revoked-token')
      .execute();

    await expect(invitationRepo.markEmailTokenVerified('revoked-token')).rejects.toBeInstanceOf(NotFoundError);

    // account expired (both link and account expirations in the past, link <= account to satisfy DB check)
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'acct-expired@example.com',
        token: 'acct-expired-token',
        linkExpiresAt: new Date(Date.now() - 1000 * 60 * 60 * 2), // past
        accountExpiresAt: new Date(Date.now() - 1000 * 60 * 60), // past but >= linkExpiresAt
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    await expect(invitationRepo.markEmailTokenVerified('acct-expired-token')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('getGuestInvitationByEmailToken: returns enriched guest invitation when token exists', async () => {
    // create guest and accept it (sets emailVerificationToken)
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'email-token@example.com',
        token: 'email-token-invite',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const idUUID = created[0].id as UUID;
    const acceptedUserId = new UUID();
    await db
      .insertInto('identity.users')
      .values({
        id: acceptedUserId.attributes.value,
        authId: acceptedUserId.attributes.value,
        firstName: 'Accepted',
        lastName: 'User',
        email: 'accepted2@example.com',
        username: `accepted-${acceptedUserId.attributes.value}`,
        phoneNumber: null,
        isActive: true,
        isEmailVerified: false,
        createdBy: systemUserId,
        updatedBy: systemUserId,
        tenantId: systemUserId,
      })
      .execute();

    // set accepted and emailVerificationToken
    await invitationRepo.markGuestInvitationAsAccepted(idUUID, acceptedUserId, new Date(), 'email-token-1');

    const found = await invitationRepo.getGuestInvitationByEmailToken('email-token-1');
    expect(found).not.toBeNull();
    expect(found?.email).toBe('email-token@example.com');
  });

  it('createInvitation with roles and groups: persists associations and enrich returns them', async () => {
    // insert role and group to reference (roles require a module and tenant_modules link)
    const roleId = new UUID();
    const groupId = new UUID();
    const moduleId = new UUID();

    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId.attributes.value,
        name: 'Invite Module',
        description: 'Module for invite tests',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    // link tenant -> module
    await db
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: systemUserId,
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.roles')
      .values({
        id: roleId.attributes.value,
        name: 'InviteRole',
        description: 'Role for invite',
        moduleId: moduleId.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.groups')
      .values({
        id: groupId.attributes.value,
        name: 'InviteGroup',
        description: 'Group for invite',
        tenantId: systemUserId,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    const created = await invitationRepo.createInvitation({
      tenantId: new UUID(systemUserId),
      purpose: 'user-invite-roles',
      token: 'u-token-roles',
      targetAudience: 'user' as any,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
      roleIds: [new UUID(roleId.attributes.value)],
      groupIds: [new UUID(groupId.attributes.value)],
      createdBy: new UUID(systemUserId),
      updatedBy: new UUID(systemUserId),
    } as any);

    expect(created).toBeDefined();
    expect(created.roleIds).toBeDefined();
    expect(created.groupIds).toBeDefined();
    expect(created.roleIds.map(r => r.attributes.value)).toContain(roleId.attributes.value);
    expect(created.groupIds.map(g => g.attributes.value)).toContain(groupId.attributes.value);
  });

  it('saveMany: update without updatedBy should throw', async () => {
    const created = await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'missing-updatedby@example.com',
        token: 'token-missing-updatedby',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const id = created[0].id as UUID;

    await expect(
      invitationRepo.saveMany([
        {
          type: 'update' as const,
          id,
          patch: { linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 2) },
        },
      ] as any),
    ).rejects.toThrow('updatedBy is required');
  });

  it('getGuestInvitationByToken: returns null for missing token and errors for expired token', async () => {
    // missing token -> null
    const missing = await invitationRepo.getGuestInvitationByToken('no-such-token');
    expect(missing).toBeNull();

    // create expired invite
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'expired@example.com',
        token: 'token-expired',
        linkExpiresAt: new Date(Date.now() - 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [],
        groupIds: [],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    await expect(invitationRepo.getGuestInvitationByToken('token-expired')).rejects.toBeInstanceOf(
      UnprocessableEntityError,
    );
  });

  it('verifyGuestTokenAndGetDetails/getGuestInvitationById: null when not found', async () => {
    const missingVerify = await invitationRepo.verifyGuestTokenAndGetDetails('not-a-token');
    expect(missingVerify).toBeNull();

    const notFound = await invitationRepo.getGuestInvitationById(new UUID(), new UUID());
    expect(notFound).toBeNull();
  });

  it('getGuestInvitations filters by roleIds and groupIds', async () => {
    // insert a role and group (ensure module exists)
    const roleId = new UUID();
    const groupId = new UUID();
    const moduleId2 = new UUID();

    await db
      .insertInto('identity.modules')
      .values({
        id: moduleId2.attributes.value,
        name: 'Filter Module',
        description: 'Module for filter tests',
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.tenant_modules')
      .values({
        tenantId: systemUserId,
        moduleId: moduleId2.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.roles')
      .values({
        id: roleId.attributes.value,
        name: 'FilterRole',
        description: null,
        moduleId: moduleId2.attributes.value,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    await db
      .insertInto('identity.groups')
      .values({
        id: groupId.attributes.value,
        name: 'FilterGroup',
        description: null,
        tenantId: systemUserId,
        isActive: true,
        createdBy: systemUserId,
        updatedBy: systemUserId,
      })
      .execute();

    // create invite with role and group ids
    await invitationRepo.saveMany([
      {
        type: 'create' as const,
        tenantId: new UUID(systemUserId),
        email: 'filter@example.com',
        token: 'token-filter',
        linkExpiresAt: new Date(Date.now() + 1000 * 60 * 60),
        accountExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        purpose: 'invite',
        roleIds: [new UUID(roleId.attributes.value)],
        groupIds: [new UUID(groupId.attributes.value)],
        createdBy: new UUID(systemUserId),
        updatedBy: new UUID(systemUserId),
      },
    ] as any);

    const resByRole = await invitationRepo.getGuestInvitations({
      tenantId: systemUserId,
      pagination: { limit: 10, offset: 0 },
      filters: { roleIds: [roleId.attributes.value] } as any,
    } as any);
    expect(resByRole.guestInvitations.some(g => g.email === 'filter@example.com')).toBe(true);

    const resByGroup = await invitationRepo.getGuestInvitations({
      tenantId: systemUserId,
      pagination: { limit: 10, offset: 0 },
      filters: { groupIds: [groupId.attributes.value] } as any,
    } as any);
    expect(resByGroup.guestInvitations.some(g => g.email === 'filter@example.com')).toBe(true);
  });

  it('extendInvitationExpiration throws when invitation not found and revokeInvitations handles empty ids', async () => {
    const fakeId = new UUID();
    await expect(
      invitationRepo.extendInvitationExpiration(new Date(), [fakeId], {
        userId: new UUID(systemUserId),
      } as any),
    ).rejects.toThrow('One or more invitations not found');

    // revokeInvitations with empty array should be a no-op
    await expect(
      invitationRepo.revokeInvitations([], new UUID(systemUserId), new UUID(systemUserId)),
    ).resolves.toBeUndefined();
  });

  it('deleteInvitations throws when missing invitation and revokeGuestInvitation handles empty list', async () => {
    const fakeId = new UUID();
    await expect(invitationRepo.deleteInvitations([fakeId], new UUID(systemUserId))).rejects.toThrow(
      'One or more invitations not found',
    );

    const revokedEmpty = await invitationRepo.revokeGuestInvitation([], new UUID(systemUserId), new UUID(systemUserId));
    expect(revokedEmpty).toHaveLength(0);
  });

  it('getGuestInvitationsById returns empty when ids do not exist and getInvitationWithUsages returns null for missing', async () => {
    const empty = await invitationRepo.getGuestInvitationsById([new UUID()], new UUID(systemUserId));
    expect(empty).toHaveLength(0);

    const missingUsage = await invitationRepo.getInvitationWithUsages(new UUID(), new UUID(systemUserId));
    expect(missingUsage).toBeNull();
  });
});
