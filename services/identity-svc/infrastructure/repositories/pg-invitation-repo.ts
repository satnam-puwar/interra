import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import type {
  IInvitationRepository,
  CreateInvitationData,
  InvitationData,
  CreateGuestInvitationData,
  GuestInvitationData,
  GuestInvitationRepoQuery,
  GuestInvitationRepoResult,
  UserInvitationRepoQuery,
  UserInvitationRepoResult,
  UserInvitationData,
} from '@domain/interfaces/invitation-repo';
import type { InvitationTargetAudience } from '@domain/interfaces/invitation-service';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgInvitationRepo implements IInvitationRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async createInvitation(data: CreateInvitationData): Promise<InvitationData> {
    return this._client.transaction().execute(async trx => {
      // Create the main invitation record
      const invitationResult = await trx
        .insertInto('identity.invitations')
        .values({
          tenantId: data.tenantId.attributes.value,
          purpose: data.purpose ?? null,
          token: data.token,
          targetAudience: data.targetAudience,
          expiresAt: data.expiresAt,
          revokedAt: null,
          revokedBy: null,
          lastUsedAt: null,
          createdBy: data.createdBy.attributes.value,
          updatedBy: data.updatedBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // Insert role associations if provided
      if (data.roleIds && data.roleIds.length > 0) {
        await trx
          .insertInto('identity.invitation_roles')
          .values(
            data.roleIds.map(roleId => ({
              invitationLinkId: invitationResult.id,
              roleId: roleId.attributes.value,
              createdBy: data.createdBy.attributes.value,
              updatedBy: data.updatedBy.attributes.value,
            })),
          )
          .execute();
      }

      // Insert group associations if provided
      if (data.groupIds && data.groupIds.length > 0) {
        await trx
          .insertInto('identity.invitation_groups')
          .values(
            data.groupIds.map(groupId => ({
              invitationLinkId: invitationResult.id,
              groupId: groupId.attributes.value,
              createdBy: data.createdBy.attributes.value,
              updatedBy: data.updatedBy.attributes.value,
            })),
          )
          .execute();
      }

      // Fetch and return the complete invitation with associations
      return this.getInvitationById(new UUID(invitationResult.id), trx) as Promise<InvitationData>;
    });
  }

  async getInvitationByToken(token: string): Promise<InvitationData | null> {
    const invitation = await this._client
      .selectFrom('identity.invitations')
      .where('token', '=', token)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!invitation) {
      return null;
    }

    return this.enrichInvitationData(invitation);
  }

  async getInvitationById(
    id: UUID,
    trx?: Kysely<IdentityDatabase>,
  ): Promise<InvitationData | null> {
    const client = trx ?? this._client;

    const invitation = await client
      .selectFrom('identity.invitations')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!invitation) {
      return null;
    }

    return this.enrichInvitationData(invitation, client);
  }

  async revokeInvitation(id: UUID, revokedBy: UUID): Promise<InvitationData> {
    const result = await this._client
      .updateTable('identity.invitations')
      .set({
        revokedAt: new Date(),
        revokedBy: revokedBy.attributes.value,
        updatedBy: revokedBy.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.enrichInvitationData(result);
  }

  async updateLastUsed(id: UUID): Promise<void> {
    await this._client
      .updateTable('identity.invitations')
      .set({
        lastUsedAt: new Date(),
      })
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .execute();
  }

  private async enrichInvitationData(
    invitation: Selectable<IdentityDatabase['identity.invitations']>,
    client?: Kysely<IdentityDatabase>,
  ): Promise<InvitationData> {
    const db = client ?? this._client;

    // Fetch associated roles
    const roles = await db
      .selectFrom('identity.invitation_roles')
      .where('invitationLinkId', '=', invitation.id)
      .select('roleId')
      .execute();

    // Fetch associated groups
    const groups = await db
      .selectFrom('identity.invitation_groups')
      .where('invitationLinkId', '=', invitation.id)
      .select('groupId')
      .execute();

    return {
      id: invitation.id,
      tenantId: invitation.tenantId,
      purpose: invitation.purpose,
      token: invitation.token,
      targetAudience: invitation.targetAudience as InvitationTargetAudience,
      expiresAt: invitation.expiresAt,
      revokedAt: invitation.revokedAt,
      revokedBy: invitation.revokedBy,
      lastUsedAt: invitation.lastUsedAt,
      createdAt: invitation.createdAt,
      updatedAt: invitation.updatedAt,
      createdBy: invitation.createdBy,
      updatedBy: invitation.updatedBy,
      isDeleted: invitation.isDeleted,
      roleIds: roles.map(r => new UUID(r.roleId)),
      groupIds: groups.map(g => new UUID(g.groupId)),
    };
  }

  async createGuestInvitation(data: CreateGuestInvitationData): Promise<GuestInvitationData> {
    return this._client.transaction().execute(async trx => {
      // Create the main guest invitation record
      const guestInvitationResult = await trx
        .insertInto('identity.guest_invitations')
        .values({
          tenantId: data.tenantId.attributes.value,
          email: data.email,
          token: data.token,
          linkExpiresAt: data.linkExpiresAt,
          accountExpiresAt: data.accountExpiresAt,
          purpose: data.purpose ?? null,
          acceptedAt: null,
          acceptedUserId: null,
          revokedAt: null,
          revokedBy: null,
          createdBy: data.createdBy.attributes.value,
          updatedBy: data.updatedBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      // Insert role associations if provided
      if (data.roleIds && data.roleIds.length > 0) {
        await trx
          .insertInto('identity.guest_invitation_roles')
          .values(
            data.roleIds.map(roleId => ({
              guestInvitationId: guestInvitationResult.id,
              roleId: roleId.attributes.value,
              createdBy: data.createdBy.attributes.value,
              updatedBy: data.updatedBy.attributes.value,
            })),
          )
          .execute();
      }

      // Insert group associations if provided
      if (data.groupIds && data.groupIds.length > 0) {
        await trx
          .insertInto('identity.guest_invitation_groups')
          .values(
            data.groupIds.map(groupId => ({
              guestInvitationId: guestInvitationResult.id,
              groupId: groupId.attributes.value,
              createdBy: data.createdBy.attributes.value,
              updatedBy: data.updatedBy.attributes.value,
            })),
          )
          .execute();
      }

      if (guestInvitationResult.id) {
        await trx
          .insertInto('identity.guest_invitation_events')
          .values({
            guestInvitationId: guestInvitationResult.id,
            eventType: 'CREATED',
            occurredAt: new Date(),
            actorId: data.createdBy.attributes.value,
            metadata: {
              email: data.email,
            },
            createdBy: data.createdBy.attributes.value,
            updatedBy: data.updatedBy.attributes.value,
          })
          .execute();
      }

      // Fetch and return the complete guest invitation with associations
      return this.getGuestInvitationById(
        new UUID(guestInvitationResult.id),
        trx,
      ) as Promise<GuestInvitationData>;
    });
  }

  async getGuestInvitationByToken(token: string): Promise<GuestInvitationData | null> {
    const guestInvitation = await this._client
      .selectFrom('identity.guest_invitations')
      .where('token', '=', token)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!guestInvitation) {
      return null;
    }

    return this.enrichGuestInvitationData(guestInvitation);
  }

  async getGuestInvitationById(
    id: UUID,
    trx?: Kysely<IdentityDatabase>,
  ): Promise<GuestInvitationData | null> {
    const client = trx ?? this._client;

    const guestInvitation = await client
      .selectFrom('identity.guest_invitations')
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!guestInvitation) {
      return null;
    }

    return this.enrichGuestInvitationData(guestInvitation, client);
  }

  async getGuestInvitations(query: GuestInvitationRepoQuery): Promise<GuestInvitationRepoResult> {
    let baseQuery = this._client
      .selectFrom('identity.guest_invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false);

    // Apply filters
    if (query.filters) {
      if (query.filters.email != null) {
        baseQuery = baseQuery.where('email', 'ilike', `%${query.filters.email}%`);
      }

      if (query.filters.status) {
        baseQuery = baseQuery.where(eb => {
          const conditions = [];

          for (const status of query.filters!.status!) {
            switch (status) {
              case 'accepted':
                conditions.push(eb('acceptedAt', 'is not', null));
                break;
              case 'revoked':
                conditions.push(eb('revokedAt', 'is not', null));
                break;
              case 'expired':
                conditions.push(
                  eb.and([
                    eb('linkExpiresAt', '<', new Date()),
                    eb('acceptedAt', 'is', null),
                    eb('revokedAt', 'is', null),
                  ]),
                );
                break;
              case 'pending':
                conditions.push(
                  eb.and([
                    eb('acceptedAt', 'is', null),
                    eb('revokedAt', 'is', null),
                    eb('linkExpiresAt', '>=', new Date()),
                  ]),
                );
                break;
            }
          }

          return conditions.length > 0 ? eb.or(conditions) : eb('id', 'is not', null);
        });
      }

      if (query.filters.roleIds && query.filters.roleIds.length > 0) {
        baseQuery = baseQuery.where(eb =>
          eb.exists(
            eb
              .selectFrom('identity.guest_invitation_roles')
              .select('guestInvitationId')
              .where('guestInvitationId', '=', eb.ref('identity.guest_invitations.id'))
              .where('roleId', 'in', query.filters!.roleIds!),
          ),
        );
      }

      if (query.filters.groupIds && query.filters.groupIds.length > 0) {
        baseQuery = baseQuery.where(eb =>
          eb.exists(
            eb
              .selectFrom('identity.guest_invitation_groups')
              .select('guestInvitationId')
              .where('guestInvitationId', '=', eb.ref('identity.guest_invitations.id'))
              .where('groupId', 'in', query.filters!.groupIds!),
          ),
        );
      }
    }

    // Apply search on email, purpose, role name, and group name
    if (query.search != null) {
      const search = `%${query.search}%`;
      baseQuery = baseQuery.where(eb =>
        eb.or([
          eb('email', 'ilike', search),
          eb('purpose', 'ilike', search),
          // Match by role name via EXISTS subquery
          eb.exists(
            eb
              .selectFrom('identity.guest_invitation_roles')
              .innerJoin(
                'identity.roles',
                'identity.roles.id',
                'identity.guest_invitation_roles.roleId',
              )
              .select('guestInvitationId')
              .where('guestInvitationId', '=', eb.ref('identity.guest_invitations.id'))
              .where('identity.roles.name', 'ilike', search),
          ),
          // Match by group name via EXISTS subquery
          eb.exists(
            eb
              .selectFrom('identity.guest_invitation_groups')
              .innerJoin(
                'identity.groups',
                'identity.groups.id',
                'identity.guest_invitation_groups.groupId',
              )
              .select('guestInvitationId')
              .where('guestInvitationId', '=', eb.ref('identity.guest_invitations.id'))
              .where('identity.groups.name', 'ilike', search),
          ),
        ]),
      );
    }

    // Get total count
    const totalQuery = baseQuery.select(eb => eb.fn.count('id').as('total'));
    const totalResult = await totalQuery.executeTakeFirst();
    const total = Number(totalResult?.total ?? 0);

    // Get total invitations, pending, accepted, expired invitations from all the records
    const analyticsQuery = this._client
      .selectFrom('identity.guest_invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false);

    const totalInvitationsQuery = analyticsQuery.select(eb => eb.fn.count('id').as('total'));
    const totalInvitationsResult = await totalInvitationsQuery.executeTakeFirst();
    const totalInvitations = Number(totalInvitationsResult?.total ?? 0);

    // Get count of pending invitations
    const pendingQuery = analyticsQuery
      .where('acceptedAt', 'is', null)
      .where('revokedAt', 'is', null);
    const pendingResult = await pendingQuery
      .select(eb => eb.fn.count('id').as('pending'))
      .executeTakeFirst();
    const pending = Number(pendingResult?.pending ?? 0);

    // Get count of accepted invitations
    const acceptedQuery = analyticsQuery.where('acceptedAt', 'is not', null);
    const acceptedResult = await acceptedQuery
      .select(eb => eb.fn.count('id').as('accepted'))
      .executeTakeFirst();
    const accepted = Number(acceptedResult?.accepted ?? 0);

    // Get count of expired invitations
    const expiredQuery = analyticsQuery
      .where('linkExpiresAt', '<', new Date())
      .where('acceptedAt', 'is', null)
      .where('revokedAt', 'is', null);
    const expiredResult = await expiredQuery
      .select(eb => eb.fn.count('id').as('expired'))
      .executeTakeFirst();
    const expired = Number(expiredResult?.expired ?? 0);

    // Apply sorting
    if (query.sort) {
      const { field, direction } = query.sort;
      // Map snake_case to camelCase for Kysely
      const fieldMap: Record<string, string> = {
        created_at: 'createdAt',
        expires_at: 'expiresAt',
        last_used_at: 'lastUsedAt',
      };
      const mappedField = fieldMap[field] ?? field;
      baseQuery = baseQuery.orderBy(sql.ref(mappedField), direction);
    } else {
      baseQuery = baseQuery.orderBy('createdAt', 'desc');
    }

    // Apply pagination
    const guestInvitations = await baseQuery
      .selectAll()
      .limit(query.pagination.limit)
      .offset(query.pagination.offset)
      .execute();

    // Enrich each guest invitation with role and group data
    const enrichedInvitations = await Promise.all(
      guestInvitations.map(async invitation => this.enrichGuestInvitationData(invitation)),
    );

    return {
      guestInvitations: enrichedInvitations,
      total,
      analytics: { totalInvitations, pending, accepted, expired },
    };
  }

  async getActiveGuestInvitationsByEmail(
    tenantId: UUID,
    email: string,
  ): Promise<GuestInvitationData[]> {
    const guestInvitations = await this._client
      .selectFrom('identity.guest_invitations')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('email', '=', email)
      .where('isDeleted', '=', false)
      .where('revokedAt', 'is', null)
      .where('acceptedAt', 'is', null)
      .where('linkExpiresAt', '>', new Date())
      .selectAll()
      .execute();
    const enrichedInvitations = await Promise.all(
      guestInvitations.map(async invitation => this.enrichGuestInvitationData(invitation)),
    );

    return enrichedInvitations;
  }

  private async enrichGuestInvitationData(
    guestInvitation: Selectable<IdentityDatabase['identity.guest_invitations']>,
    client?: Kysely<IdentityDatabase>,
  ): Promise<GuestInvitationData> {
    const db = client ?? this._client;

    // Fetch associated roles with their details
    const roles = await db
      .selectFrom('identity.guest_invitation_roles')
      .innerJoin('identity.roles', 'identity.roles.id', 'identity.guest_invitation_roles.roleId')
      .where('guestInvitationId', '=', guestInvitation.id)
      .select([
        'identity.guest_invitation_roles.roleId as id',
        'identity.roles.name',
        'identity.roles.description',
      ])
      .execute();

    // Fetch associated groups with their details
    const groups = await db
      .selectFrom('identity.guest_invitation_groups')
      .innerJoin(
        'identity.groups',
        'identity.groups.id',
        'identity.guest_invitation_groups.groupId',
      )
      .where('guestInvitationId', '=', guestInvitation.id)
      .select([
        'identity.guest_invitation_groups.groupId as id',
        'identity.groups.name',
        'identity.groups.description',
      ])
      .execute();

    return {
      id: guestInvitation.id,
      tenantId: guestInvitation.tenantId,
      email: guestInvitation.email,
      token: guestInvitation.token,
      linkExpiresAt: guestInvitation.linkExpiresAt,
      accountExpiresAt: guestInvitation.accountExpiresAt,
      purpose: guestInvitation.purpose,
      acceptedAt: guestInvitation.acceptedAt,
      acceptedUserId: guestInvitation.acceptedUserId,
      revokedAt: guestInvitation.revokedAt,
      revokedBy: guestInvitation.revokedBy,
      createdAt: guestInvitation.createdAt,
      updatedAt: guestInvitation.updatedAt,
      createdBy: guestInvitation.createdBy,
      updatedBy: guestInvitation.updatedBy,
      isDeleted: guestInvitation.isDeleted,
      roles: roles.map(r => ({
        id: r.id,
        name: r.name,
        description: r.description,
      })),
      groups: groups.map(g => ({
        id: g.id,
        name: g.name,
        description: g.description,
      })),
    };
  }

  private async enrichUserInvitationData(
    invitation: Selectable<IdentityDatabase['identity.invitations']>,
    client?: Kysely<IdentityDatabase>,
  ): Promise<UserInvitationData> {
    const db = client ?? this._client;

    // Fetch associated roles with their details
    const roles = await db
      .selectFrom('identity.invitation_roles')
      .innerJoin('identity.roles', 'identity.roles.id', 'identity.invitation_roles.roleId')
      .where('invitationLinkId', '=', invitation.id)
      .select([
        'identity.invitation_roles.roleId as id',
        'identity.roles.name',
        'identity.roles.description',
      ])
      .execute();

    // Fetch associated groups with their details
    const groups = await db
      .selectFrom('identity.invitation_groups')
      .innerJoin('identity.groups', 'identity.groups.id', 'identity.invitation_groups.groupId')
      .where('invitationLinkId', '=', invitation.id)
      .select([
        'identity.invitation_groups.groupId as id',
        'identity.groups.name',
        'identity.groups.description',
      ])
      .execute();

    return {
      id: invitation.id,
      tenantId: invitation.tenantId,
      purpose: invitation.purpose,
      token: invitation.token,
      targetAudience: invitation.targetAudience as InvitationTargetAudience,
      expiresAt: invitation.expiresAt,
      revokedAt: invitation.revokedAt,
      revokedBy: invitation.revokedBy,
      lastUsedAt: invitation.lastUsedAt,
      createdAt: invitation.createdAt,
      roles: roles.map(r => ({
        id: r.id,
        name: r.name,
        description: r.description,
      })),
      groups: groups.map(g => ({
        id: g.id,
        name: g.name,
        description: g.description,
      })),
    };
  }

  async getUserInvitations(query: UserInvitationRepoQuery): Promise<UserInvitationRepoResult> {
    let baseQuery = this._client
      .selectFrom('identity.invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false);

    // Apply filters
    if (query.filters) {
      if (query.filters.status) {
        baseQuery = baseQuery.where(eb => {
          const conditions = [];

          for (const status of query.filters!.status!) {
            switch (status) {
              case 'revoked':
                conditions.push(eb('revokedAt', 'is not', null));
                break;
              case 'expired':
                conditions.push(
                  eb.and([eb('expiresAt', '<', new Date()), eb('revokedAt', 'is', null)]),
                );
                break;
              case 'pending':
                conditions.push(
                  eb.and([
                    eb('lastUsedAt', 'is', null),
                    eb('revokedAt', 'is', null),
                    eb('expiresAt', '>=', new Date()),
                  ]),
                );
                break;
            }
          }

          return conditions.length > 0 ? eb.or(conditions) : eb('id', 'is not', null);
        });
      }

      if (query.filters.roleIds && query.filters.roleIds.length > 0) {
        baseQuery = baseQuery.where(eb =>
          eb.exists(
            eb
              .selectFrom('identity.invitation_roles')
              .select('invitationLinkId')
              .where('invitationLinkId', '=', eb.ref('identity.invitations.id'))
              .where('roleId', 'in', query.filters!.roleIds!),
          ),
        );
      }

      if (query.filters.groupIds && query.filters.groupIds.length > 0) {
        baseQuery = baseQuery.where(eb =>
          eb.exists(
            eb
              .selectFrom('identity.invitation_groups')
              .select('invitationLinkId')
              .where('invitationLinkId', '=', eb.ref('identity.invitations.id'))
              .where('groupId', 'in', query.filters!.groupIds!),
          ),
        );
      }
    }

    // Apply search on email, purpose, role name, and group name
    if (query.search != null) {
      const search = `%${query.search}%`;
      baseQuery = baseQuery.where(eb =>
        eb.or([
          eb('purpose', 'ilike', search),
          // Match by role name via EXISTS subquery
          eb.exists(
            eb
              .selectFrom('identity.invitation_roles')
              .innerJoin('identity.roles', 'identity.roles.id', 'identity.invitation_roles.roleId')
              .select('invitationLinkId')
              .where('invitationLinkId', '=', eb.ref('identity.invitations.id'))
              .where('identity.roles.name', 'ilike', search),
          ),
          // Match by group name via EXISTS subquery
          eb.exists(
            eb
              .selectFrom('identity.invitation_groups')
              .innerJoin(
                'identity.groups',
                'identity.groups.id',
                'identity.invitation_groups.groupId',
              )
              .select('invitationLinkId')
              .where('invitationLinkId', '=', eb.ref('identity.invitations.id'))
              .where('identity.groups.name', 'ilike', search),
          ),
        ]),
      );
    }

    // Get total count
    const totalQuery = baseQuery.select(eb => eb.fn.count('id').as('total'));
    const totalResult = await totalQuery.executeTakeFirst();
    const total = Number(totalResult?.total ?? 0);

    // Get totalInvitations, active, revoked, expiring, unused, expired, totalUsers from all the records
    const analyticsQuery = this._client
      .selectFrom('identity.invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false);

    const totalInvitationsQuery = analyticsQuery.select(eb => eb.fn.count('id').as('total'));
    const totalInvitationsResult = await totalInvitationsQuery.executeTakeFirst();
    const totalInvitations = Number(totalInvitationsResult?.total ?? 0);

    // Get active invitations
    const activeQuery = analyticsQuery.where('revokedAt', 'is', null);
    const activeResult = await activeQuery
      .select(eb => eb.fn.count('id').as('active'))
      .executeTakeFirst();
    const activeCount = Number(activeResult?.active ?? 0);

    // Get revoked invitations
    const revokedQuery = analyticsQuery.where('revokedAt', 'is not', null);
    const revokedResult = await revokedQuery
      .select(eb => eb.fn.count('id').as('revoked'))
      .executeTakeFirst();
    const revoked = Number(revokedResult?.revoked ?? 0);

    // Get expiring invitations (within next 7 days)
    const now = new Date();
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(now.getDate() + 7);
    const expiringQuery = analyticsQuery
      .where('revokedAt', 'is', null)
      .where('expiresAt', '>=', now)
      .where('expiresAt', '<=', sevenDaysLater);
    const expiringResult = await expiringQuery
      .select(eb => eb.fn.count('id').as('expiring'))
      .executeTakeFirst();
    const expiring = Number(expiringResult?.expiring ?? 0);

    // Get unused invitations (never used)
    const unusedQuery = analyticsQuery
      .where('revokedAt', 'is', null)
      .where('lastUsedAt', 'is', null);
    const unusedResult = await unusedQuery
      .select(eb => eb.fn.count('id').as('unused'))
      .executeTakeFirst();
    const unused = Number(unusedResult?.unused ?? 0);

    // Get expired invitations
    const expiredQuery = analyticsQuery
      .where('revokedAt', 'is', null)
      .where('expiresAt', '<', new Date());
    const expiredResult = await expiredQuery
      .select(eb => eb.fn.count('id').as('expired'))
      .executeTakeFirst();
    const expired = Number(expiredResult?.expired ?? 0);

    // Get total users who have used invitations.
    const totalUsersQuery = this._client
      .selectFrom('identity.invitation_usages')
      .where('invitationLinkId', 'in', eb =>
        eb
          .selectFrom('identity.invitations')
          .where('tenantId', '=', query.tenantId)
          .where('isDeleted', '=', false)
          .select('id'),
      )
      .select(({ fn, ref }) => fn.count(sql`distinct ${ref('userId')}`).as('totalUsers'));
    const totalUsersResult = await totalUsersQuery.executeTakeFirst();
    const totalUsers = Number(totalUsersResult?.totalUsers ?? 0);

    // Apply sorting
    if (query.sort) {
      const { field, direction } = query.sort;
      baseQuery = baseQuery.orderBy(field, direction);
    } else {
      baseQuery = baseQuery.orderBy('createdAt', 'desc');
    }

    // Apply pagination
    const userInvitations = await baseQuery
      .selectAll()
      .limit(query.pagination.limit)
      .offset(query.pagination.offset)
      .execute();

    // Enrich each user invitation with role and group data
    const enrichedInvitations = await Promise.all(
      userInvitations.map(async invitation => this.enrichUserInvitationData(invitation)),
    );

    return {
      userInvitations: enrichedInvitations,
      total,
      analytics: {
        totalInvitations,
        expired,
        active: activeCount,
        revoked,
        expiring,
        unused,
        totalUsers,
      },
    };
  }
}
