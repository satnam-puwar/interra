import type { ExpressionWrapper, Kysely, Selectable, SqlBool } from 'kysely';
import { sql, NoResultError } from 'kysely';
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
  GetGuestInvitationById,
} from '@domain/interfaces/invitation-repo';
import type { InvitationTargetAudience, UserInvitationDetails } from '@domain/interfaces/invitation-service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import { ForbiddenError, UnprocessableEntityError, NotFoundError } from '@intterra/errors';
import { GuestInvitation, Invitation } from '@domain/entities';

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
          purpose: data.purpose,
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
      if (data.roleIds.length > 0) {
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
      if (data.groupIds.length > 0) {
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

  async getInvitationById(id: UUID, trx?: Kysely<IdentityDatabase>): Promise<InvitationData | null> {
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

  /**
   * Save many guest invitations in a single transaction.
   * Supports creating new guest invitations and updating existing ones.
   *
   * Accepts items of two shapes:
   * - { type: 'create', payload: CreateGuestInvitationData }
   * - { type: 'update', id: UUID, tenantId: UUID, patch: { linkExpiresAt? }, updatedBy: UUID }
   *
   * Returns the array of GuestInvitationData for created/updated records (only created records are fully enriched).
   */
  async saveMany(
    items: Array<
      | (CreateGuestInvitationData & { type: 'create' })
      | { type: 'update'; id: UUID; patch: Partial<CreateGuestInvitationData> }
    >,
  ): Promise<GuestInvitationData[]> {
    return this._client.transaction().execute(async trx => {
      const createdResults: GuestInvitationData[] = [];

      for (const item of items) {
        if (item.type === 'create') {
          const data = item as CreateGuestInvitationData & { type: 'create' };

          const guestInvitationResult = await trx
            .insertInto('identity.guest_invitations')
            .values({
              tenantId: data.tenantId.attributes.value,
              email: data.email,
              token: data.token,
              linkExpiresAt: data.linkExpiresAt,
              accountExpiresAt: data.accountExpiresAt,
              purpose: data.purpose,
              acceptedAt: null,
              acceptedUserId: null,
              revokedAt: null,
              revokedBy: null,
              createdBy: data.createdBy.attributes.value,
              updatedBy: data.updatedBy.attributes.value,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

          if (data.roleIds.length > 0) {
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

          if (data.groupIds.length > 0) {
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

          // Enrich and collect created invitation
          const enriched = await this.getGuestInvitationById(new UUID(guestInvitationResult.id), data.tenantId, trx);

          if (enriched) createdResults.push(enriched);
        } else {
          // update existing: derive tenantId from DB and updatedBy from patch
          const { id, patch } = item as {
            type: 'update';
            id: UUID;
            patch: Partial<CreateGuestInvitationData>;
          };

          // Fetch existing invitation to determine tenantId
          const existing = await trx
            .selectFrom('identity.guest_invitations')
            .where('id', '=', id.attributes.value)
            .where('isDeleted', '=', false)
            .select(['tenantId', 'linkExpiresAt'])
            .executeTakeFirst();

          if (!existing) {
            // nothing to update for a non-existing invitation; continue to next item
            continue;
          }

          // Determine updatedBy from patch (required)
          const updatedBy = patch.updatedBy as unknown as UUID | undefined;
          if (!updatedBy) {
            throw new UnprocessableEntityError('updatedBy is required in patch for update operations');
          }

          // Build update set
          const setPayload: Record<string, unknown> = { updatedBy: updatedBy.attributes.value };
          if (patch.linkExpiresAt) setPayload.linkExpiresAt = patch.linkExpiresAt;

          const res = await trx
            .updateTable('identity.guest_invitations')
            .set(setPayload)
            .where('id', '=', id.attributes.value)
            .where('tenantId', '=', existing.tenantId)
            .where('isDeleted', '=', false)
            .returningAll()
            .execute();

          // If we updated rows, log an EXTENDED event when expiry was changed
          if (res.length > 0 && patch.linkExpiresAt) {
            const eventInserts = res.map(invitation => ({
              guestInvitationId: invitation.id,
              eventType: 'EXTENDED',
              occurredAt: new Date(),
              actorId: updatedBy.attributes.value,
              metadata: { patch: { ...patch } },
              createdBy: updatedBy.attributes.value,
              updatedBy: updatedBy.attributes.value,
            }));

            await trx.insertInto('identity.guest_invitation_events').values(eventInserts).execute();
          }
        }
      }

      return createdResults;
    });
  }

  async getGuestInvitationByToken(
    token: string,
  ): Promise<{ id: UUID; token: string; email: string; agency: string } | null> {
    // In this query join the tenants table and get the agency name
    const guestInvitation = await this._client
      .selectFrom('identity.guest_invitations')
      .innerJoin('identity.tenants', 'identity.guest_invitations.tenantId', 'identity.tenants.id')
      .where('identity.guest_invitations.token', '=', token)
      .where('identity.guest_invitations.isDeleted', '=', false)
      .select([
        'identity.guest_invitations.id',
        'identity.guest_invitations.email',
        'identity.guest_invitations.token',
        'identity.tenants.name as tenantName',
        'identity.guest_invitations.acceptedAt',
        'identity.guest_invitations.linkExpiresAt',
        'identity.guest_invitations.revokedAt',
      ])
      .executeTakeFirst();

    if (!guestInvitation) {
      return null;
    }

    if (guestInvitation.acceptedAt !== null) {
      throw new UnprocessableEntityError('This invitation link has already been used to create an account.');
    }

    if (guestInvitation.revokedAt !== null) {
      throw new ForbiddenError('This invitation link has been revoked.');
    }

    if (guestInvitation.linkExpiresAt < new Date()) {
      throw new UnprocessableEntityError('This invitation link has expired and is no longer valid.');
    }

    return {
      token: guestInvitation.token,
      email: guestInvitation.email,
      agency: guestInvitation.tenantName,
      id: new UUID(guestInvitation.id),
    };
  }

  async getGuestInvitationById(
    id: UUID,
    tenantId: UUID,
    trx?: Kysely<IdentityDatabase>,
  ): Promise<GuestInvitationData | null> {
    const client = trx ?? this._client;

    const guestInvitation = await client
      .selectFrom('identity.guest_invitations')
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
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
          const conditions: ExpressionWrapper<IdentityDatabase, `identity.guest_invitations`, SqlBool>[] = [];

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

    // Apply search on email, purpose, role name, group name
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
              .innerJoin('identity.roles', 'identity.roles.id', 'identity.guest_invitation_roles.roleId')
              .select('guestInvitationId')
              .where('guestInvitationId', '=', eb.ref('identity.guest_invitations.id'))
              .where('identity.roles.name', 'ilike', search),
          ),
          // Match by group name via EXISTS subquery
          eb.exists(
            eb
              .selectFrom('identity.guest_invitation_groups')
              .innerJoin('identity.groups', 'identity.groups.id', 'identity.guest_invitation_groups.groupId')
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
    const now = new Date();

    const guestAnalyticsRow = await this._client
      .selectFrom('identity.guest_invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false)
      .select(eb => [
        eb.fn.count('id').as('totalInvitations'),
        // pending: not accepted, not revoked, not expired
        eb.fn
          .sum(
            eb
              .case()
              .when(eb.and([eb('acceptedAt', 'is', null), eb('revokedAt', 'is', null), eb('linkExpiresAt', '>=', now)]))
              .then(1)
              .else(0)
              .end(),
          )
          .as('pending'),
        // accepted
        eb.fn.sum(eb.case().when('acceptedAt', 'is not', null).then(1).else(0).end()).as('accepted'),
        // expired: past linkExpiresAt, not accepted, not revoked
        eb.fn
          .sum(
            eb
              .case()
              .when(eb.and([eb('linkExpiresAt', '<', now), eb('acceptedAt', 'is', null), eb('revokedAt', 'is', null)]))
              .then(1)
              .else(0)
              .end(),
          )
          .as('expired'),
      ])
      .executeTakeFirst();

    const totalInvitations = Number(guestAnalyticsRow?.totalInvitations ?? 0);
    const pending = Number(guestAnalyticsRow?.pending ?? 0);
    const accepted = Number(guestAnalyticsRow?.accepted ?? 0);
    const expired = Number(guestAnalyticsRow?.expired ?? 0);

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

  async getActiveGuestInvitationsByEmail(tenantId: UUID, email: string): Promise<GuestInvitationData[]> {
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
      .select(['identity.guest_invitation_roles.roleId as id', 'identity.roles.name', 'identity.roles.description'])
      .execute();

    // Fetch associated groups with their details
    const groups = await db
      .selectFrom('identity.guest_invitation_groups')
      .innerJoin('identity.groups', 'identity.groups.id', 'identity.guest_invitation_groups.groupId')
      .where('guestInvitationId', '=', guestInvitation.id)
      .select(['identity.guest_invitation_groups.groupId as id', 'identity.groups.name', 'identity.groups.description'])
      .execute();

    return {
      id: new UUID(guestInvitation.id),
      tenantId: new UUID(guestInvitation.tenantId),
      email: guestInvitation.email,
      token: guestInvitation.token,
      linkExpiresAt: guestInvitation.linkExpiresAt,
      accountExpiresAt: guestInvitation.accountExpiresAt,
      purpose: guestInvitation.purpose,
      acceptedAt: guestInvitation.acceptedAt,
      acceptedUserId: guestInvitation.acceptedUserId !== null ? new UUID(guestInvitation.acceptedUserId) : null,
      revokedAt: guestInvitation.revokedAt,
      revokedBy: guestInvitation.revokedBy !== null ? new UUID(guestInvitation.revokedBy) : null,
      createdAt: guestInvitation.createdAt,
      updatedAt: guestInvitation.updatedAt,
      createdBy: new UUID(guestInvitation.createdBy),
      updatedBy: new UUID(guestInvitation.updatedBy),
      isDeleted: guestInvitation.isDeleted,
      roles: roles.map(r => ({
        id: new UUID(r.id),
        name: r.name,
        description: r.description,
      })),
      groups: groups.map(g => ({
        id: new UUID(g.id),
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
      .select(['identity.invitation_roles.roleId as id', 'identity.roles.name', 'identity.roles.description'])
      .execute();

    // Fetch associated groups with their details
    const groups = await db
      .selectFrom('identity.invitation_groups')
      .innerJoin('identity.groups', 'identity.groups.id', 'identity.invitation_groups.groupId')
      .where('invitationLinkId', '=', invitation.id)
      .select(['identity.invitation_groups.groupId as id', 'identity.groups.name', 'identity.groups.description'])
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
          const conditions: ExpressionWrapper<IdentityDatabase, `identity.invitations`, SqlBool>[] = [];

          for (const status of query.filters!.status!) {
            switch (status) {
              case 'revoked':
                conditions.push(eb('revokedAt', 'is not', null));
                break;
              case 'expired':
                conditions.push(eb.and([eb('expiresAt', '<', new Date()), eb('revokedAt', 'is', null)]));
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
              .innerJoin('identity.groups', 'identity.groups.id', 'identity.invitation_groups.groupId')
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

    // Consolidated analytics (totalInvitations, active, revoked, expiring, unused, expired, totalUsers)
    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const analyticsRow = await this._client
      .selectFrom('identity.invitations')
      .where('tenantId', '=', query.tenantId)
      .where('isDeleted', '=', false)
      .select(eb => [
        eb.fn.count('id').as('totalInvitations'),
        eb.fn
          .sum(
            eb
              .case()
              .when(eb.and([eb('revokedAt', 'is', null), eb('expiresAt', '>=', now)]))
              .then(1)
              .else(0)
              .end(),
          )
          .as('active'),
        eb.fn.sum(eb.case().when('revokedAt', 'is not', null).then(1).else(0).end()).as('revoked'),
        eb.fn
          .sum(
            eb
              .case()
              .when(
                eb.and([
                  eb('revokedAt', 'is', null),
                  eb('expiresAt', '>=', now),
                  eb('expiresAt', '<=', sevenDaysLater),
                ]),
              )
              .then(1)
              .else(0)
              .end(),
          )
          .as('expiring'),
        eb.fn
          .sum(
            eb
              .case()
              .when(eb.and([eb('revokedAt', 'is', null), eb('lastUsedAt', 'is', null)]))
              .then(1)
              .else(0)
              .end(),
          )
          .as('unused'),
        eb.fn
          .sum(
            eb
              .case()
              .when(eb.and([eb('revokedAt', 'is', null), eb('expiresAt', '<', now)]))
              .then(1)
              .else(0)
              .end(),
          )
          .as('expired'),
        sql<number>`(
          select count(distinct iu."user_id")
          from identity.invitation_usages iu
          where iu."invitation_link_id" in (
            select i2.id
            from identity.invitations i2
            where i2."tenant_id" = ${query.tenantId}
              and i2."is_deleted" = false
          )
        )`.as('totalUsers'),
      ])
      .executeTakeFirst();

    const totalInvitations = Number(analyticsRow?.totalInvitations ?? 0);
    const activeCount = Number(analyticsRow?.active ?? 0);
    const revoked = Number(analyticsRow?.revoked ?? 0);
    const expiring = Number(analyticsRow?.expiring ?? 0);
    const unused = Number(analyticsRow?.unused ?? 0);
    const expired = Number(analyticsRow?.expired ?? 0);
    const totalUsers = Number(analyticsRow?.totalUsers ?? 0);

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

  async extendInvitationExpiration(expiresAt: Date, invitationIds: UUID[], principal: Principal): Promise<void> {
    // Fetch invitations to ensure they exist and belong to the tenant
    const invitations = await this._client
      .selectFrom('identity.invitations')
      .where(
        'id',
        'in',
        invitationIds.map(id => id.attributes.value),
      )
      .where('isDeleted', '=', false)
      .selectAll()
      .execute();

    if (invitations.length !== invitationIds.length) {
      throw new Error('One or more invitations not found or do not belong to the tenant');
    }

    // Update expiration date for the invitations
    await this._client
      .updateTable('identity.invitations')
      .set({
        expiresAt,
        updatedBy: principal.userId.attributes.value,
      })
      .where(
        'id',
        'in',
        invitationIds.map(id => id.attributes.value),
      )
      .where('isDeleted', '=', false)
      .execute();
  }

  async revokeInvitations(ids: UUID[], tenantId: UUID, revokedBy: UUID): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await this._client
      .updateTable('identity.invitations')
      .set({
        revokedAt: new Date(),
        revokedBy: revokedBy.attributes.value,
        updatedBy: revokedBy.attributes.value,
      })
      .where(
        'id',
        'in',
        ids.map(id => id.attributes.value),
      )
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .where('revokedAt', 'is', null) // Only revoke if not already revoked
      .execute();
  }

  // Hard delete invitations. Also delete the associated roles and groups mappings
  async deleteInvitations(invitationIds: UUID[], tenantId: UUID): Promise<void> {
    // Fetch invitations to ensure they exist and belong to the tenant
    const invitations = await this._client
      .selectFrom('identity.invitations')
      .where(
        'id',
        'in',
        invitationIds.map(id => id.attributes.value),
      )
      .where('isDeleted', '=', false)
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .execute();

    if (invitations.length !== invitationIds.length) {
      throw new Error('One or more invitations not found or do not belong to the tenant');
    }

    await this._client.transaction().execute(async trx => {
      // Delete associated roles
      await trx
        .deleteFrom('identity.invitation_roles')
        .where(
          'invitationLinkId',
          'in',
          invitationIds.map(id => id.attributes.value),
        )
        .execute();

      // Delete associated groups
      await trx
        .deleteFrom('identity.invitation_groups')
        .where(
          'invitationLinkId',
          'in',
          invitationIds.map(id => id.attributes.value),
        )
        .execute();

      // Delete invitation usages
      await trx
        .deleteFrom('identity.invitation_usages')
        .where(
          'invitationLinkId',
          'in',
          invitationIds.map(id => id.attributes.value),
        )
        .execute();

      // Finally, delete the invitations
      await trx
        .deleteFrom('identity.invitations')
        .where(
          'id',
          'in',
          invitationIds.map(id => id.attributes.value),
        )
        .execute();
    });
  }

  async getUserInvitationByToken(token: string): Promise<Invitation | null> {
    const invitation = await this._client
      .selectFrom('identity.invitations')
      .where('token', '=', token)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!invitation) {
      return null;
    }

    return Invitation.create(
      {
        tenantId: new UUID(invitation.tenantId),
        purpose: invitation.purpose ?? null,
        token: invitation.token,
        targetAudience: invitation.targetAudience as InvitationTargetAudience,
        expiresAt: invitation.expiresAt,
        revokedAt: invitation.revokedAt ?? null,
        revokedBy: invitation.revokedBy ?? null,
        lastUsedAt: invitation.lastUsedAt ?? null,
        roleIds: [],
        groupIds: [],
      },
      new UUID(invitation.createdBy),
      new UUID(invitation.updatedBy),
      new UUID(invitation.id),
    );
  }

  async useInvitation(id: UUID, userId: UUID): Promise<void> {
    await this._client.transaction().execute(async trx => {
      try {
        await trx
          .updateTable('identity.invitations')
          .set({
            lastUsedAt: new Date(),
          })
          .where('id', '=', id.attributes.value)
          .where('isDeleted', '=', false)
          .returningAll()
          .executeTakeFirstOrThrow();
      } catch (err) {
        if (err instanceof NoResultError) {
          // In case the invitation does not exist at the time of usage
          throw new NotFoundError(`Invitation ${id.attributes.value} not found`);
        }
        throw err;
      }

      await trx
        .insertInto('identity.invitation_usages')
        .values({
          invitationLinkId: id.attributes.value,
          userId: userId.attributes.value,
          createdBy: userId.attributes.value,
          updatedBy: userId.attributes.value,
          usedAt: new Date(),
        })
        .onConflict(oc => oc.columns(['invitationLinkId', 'userId']).doNothing())
        .execute();
    });
  }

  async getAllInvitationsForTenant(tenantId: UUID): Promise<Invitation[]> {
    // Fetch all invitations for tenant
    const rows = await this._client
      .selectFrom('identity.invitations')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .execute();

    if (rows.length === 0) return [];

    const invitationIds = rows.map(r => r.id);

    // Fetch all role mappings for these invitations in one query
    const roleRows = await this._client
      .selectFrom('identity.invitation_roles')
      .where('invitationLinkId', 'in', invitationIds)
      .select(['invitationLinkId', 'roleId'])
      .execute();

    // Fetch all group mappings for these invitations in one query
    const groupRows = await this._client
      .selectFrom('identity.invitation_groups')
      .where('invitationLinkId', 'in', invitationIds)
      .select(['invitationLinkId', 'groupId'])
      .execute();

    const roleMap = new Map<string, UUID[]>();
    for (const r of roleRows) {
      const arr = roleMap.get(r.invitationLinkId) ?? [];
      arr.push(new UUID(r.roleId));
      roleMap.set(r.invitationLinkId, arr);
    }

    const groupMap = new Map<string, UUID[]>();
    for (const g of groupRows) {
      const arr = groupMap.get(g.invitationLinkId) ?? [];
      arr.push(new UUID(g.groupId));
      groupMap.set(g.invitationLinkId, arr);
    }

    // Map DB rows to domain Invitation entities
    return rows.map(row => {
      const entity = Invitation.create(
        {
          tenantId: new UUID(row.tenantId),
          purpose: row.purpose ?? null,
          token: row.token,
          targetAudience: row.targetAudience as InvitationTargetAudience,
          expiresAt: row.expiresAt,
          revokedAt: row.revokedAt ?? null,
          revokedBy: row.revokedBy ?? null,
          lastUsedAt: row.lastUsedAt ?? null,
          roleIds: roleMap.get(row.id) ?? [],
          groupIds: groupMap.get(row.id) ?? [],
        },
        new UUID(row.createdBy),
        new UUID(row.updatedBy),
        new UUID(row.id),
      );

      return entity;
    });
  }

  async getAllGuestInvitationsForTenant(tenantId: UUID): Promise<GuestInvitation[]> {
    // Fetch all guest invitations for tenant in one query
    const rows = await this._client
      .selectFrom('identity.guest_invitations')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .execute();

    if (rows.length === 0) return [];

    const invitationIds = rows.map(r => r.id);

    // Fetch all role mappings for these invitations in one query
    const roleRows = await this._client
      .selectFrom('identity.guest_invitation_roles')
      .where('guestInvitationId', 'in', invitationIds)
      .select(['guestInvitationId', 'roleId'])
      .execute();

    // Fetch all group mappings for these invitations in one query
    const groupRows = await this._client
      .selectFrom('identity.guest_invitation_groups')
      .where('guestInvitationId', 'in', invitationIds)
      .select(['guestInvitationId', 'groupId'])
      .execute();

    // Build maps: invitationId -> [roleId]
    const roleMap = new Map<string, UUID[]>();
    for (const r of roleRows) {
      const arr = roleMap.get(r.guestInvitationId) ?? [];
      arr.push(new UUID(r.roleId));
      roleMap.set(r.guestInvitationId, arr);
    }

    const groupMap = new Map<string, UUID[]>();
    for (const g of groupRows) {
      const arr = groupMap.get(g.guestInvitationId) ?? [];
      arr.push(new UUID(g.groupId));
      groupMap.set(g.guestInvitationId, arr);
    }

    // Map DB rows to domain entities (no per-row DB calls)
    return rows.map(row => {
      const entity = GuestInvitation.create(
        {
          tenantId: row.tenantId,
          email: row.email,
          token: row.token,
          linkExpiresAt: row.linkExpiresAt,
          accountExpiresAt: row.accountExpiresAt,
          purpose: row.purpose ?? '',
          acceptedAt: row.acceptedAt ?? null,
          acceptedUserId: row.acceptedUserId != null && row.acceptedUserId !== '' ? new UUID(row.acceptedUserId) : null,
          revokedAt: row.revokedAt ?? null,
          revokedBy: row.revokedBy != null && row.revokedBy !== '' ? new UUID(row.revokedBy) : null,
          emailVerificationToken: row.emailVerificationToken ?? null,
        },
        new UUID(row.createdBy),
        new UUID(row.updatedBy),
      );

      // Attach only ids for roles/groups
      entity.attributes.roleIds = roleMap.get(row.id) ?? [];
      entity.attributes.groupIds = groupMap.get(row.id) ?? [];

      return entity;
    });
  }

  async markGuestInvitationAsAccepted(
    id: UUID,
    userId: UUID,
    acceptedAt: Date,
    emailVerificationToken: string,
  ): Promise<GuestInvitationData> {
    return this._client.transaction().execute(async trx => {
      const updated = await trx
        .updateTable('identity.guest_invitations')
        .set({
          acceptedAt,
          acceptedUserId: userId.attributes.value,
          updatedBy: userId.attributes.value,
          emailVerificationToken,
        })
        .where('id', '=', id.attributes.value)
        .where('isDeleted', '=', false)
        .returningAll()
        .executeTakeFirstOrThrow();

      if (updated.id) {
        await trx
          .insertInto('identity.guest_invitation_events')
          .values({
            guestInvitationId: updated.id,
            eventType: 'ACCEPTED',
            occurredAt: new Date(),
            actorId: userId.attributes.value,
            metadata: {
              userId: userId.attributes.value,
            },
            createdBy: userId.attributes.value,
            updatedBy: userId.attributes.value,
          })
          .execute();
      }

      return this.getGuestInvitationById(
        new UUID(updated.id),
        new UUID(updated.tenantId),
        trx,
      ) as Promise<GuestInvitationData>;
    });
  }

  async verifyGuestTokenAndGetDetails(token: string): Promise<GuestInvitationData | null> {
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

  async getInvitationWithUsages(id: UUID, tenantId: UUID): Promise<UserInvitationDetails | null> {
    const invitation = await this._client
      .selectFrom('identity.invitations')
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!invitation) {
      return null;
    }

    // Core invitation with roles and groups
    const enrichedInvitation = await this.enrichUserInvitationData(invitation);

    // Analytics: total usage count and last used timestamp
    const usageAgg = (await this._client
      .selectFrom('identity.invitation_usages')
      .where('invitationLinkId', '=', invitation.id)
      .select(eb => [eb.fn.count('id').as('totalUsage'), eb.fn.max('usedAt').as('lastUsedAt')])
      .executeTakeFirst()) as { totalUsage: unknown; lastUsedAt: Date | null } | undefined;

    const totalUsage = Number(usageAgg?.totalUsage ?? 0);
    const lastUsedAt = usageAgg?.lastUsedAt ?? null;

    // Days left to expire (null if already expired)
    const now = new Date();
    const { expiresAt } = enrichedInvitation;
    const daysLeftToExpire =
      expiresAt > now ? Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;

    // Recent usages: group by usedAt and include count per timestamp; set location to 'New york'
    const recentUsageGroups = (await this._client
      .selectFrom('identity.invitation_usages')
      .where('invitationLinkId', '=', invitation.id)
      .select(['usedAt'])
      .select(eb => eb.fn.count('id').as('count'))
      .groupBy('usedAt')
      .orderBy('usedAt', 'desc')
      .limit(10)
      .execute()) as Array<{ usedAt: Date; count: unknown }>;

    const recentUsages = recentUsageGroups.map(g => ({
      usedAt: g.usedAt,
      location: 'New York, NY' as const,
      count: Number(g.count ?? 0),
    }));

    return {
      invitationDetails: {
        id: new UUID(enrichedInvitation.id),
        tenantId: new UUID(enrichedInvitation.tenantId),
        purpose: enrichedInvitation.purpose,
        token: enrichedInvitation.token,
        targetAudience: enrichedInvitation.targetAudience,
        expiresAt: enrichedInvitation.expiresAt,
        revokedAt: enrichedInvitation.revokedAt,
        lastUsedAt: enrichedInvitation.lastUsedAt,
        createdAt: enrichedInvitation.createdAt,
        isDeleted: invitation.isDeleted,
        roles: enrichedInvitation.roles,
        groups: enrichedInvitation.groups,
      },
      analytics: {
        totalUsage,
        lastUsedAt,
        daysLeftToExpire,
      },
      recentUsages,
    };
  }

  async revokeGuestInvitation(invitationIds: UUID[], revokedBy: UUID, tenantId: UUID): Promise<GuestInvitationData[]> {
    // Here at once we revoke multiple invitations, but we want to return the details of each revoked invitation
    return this._client.transaction().execute(async trx => {
      if (invitationIds.length === 0) return [];
      const revokedInvitations = await trx
        .updateTable('identity.guest_invitations')
        .set({
          revokedAt: new Date(),
          revokedBy: revokedBy.attributes.value,
          updatedBy: revokedBy.attributes.value,
        })
        .where(
          'id',
          'in',
          invitationIds.map(id => id.attributes.value),
        )
        .where('isDeleted', '=', false)
        .where('revokedAt', 'is', null) // Only revoke if not already revoked
        .where('tenantId', '=', tenantId.attributes.value)
        .returningAll()
        .execute();

      if (revokedInvitations.length === 0) {
        return [];
      }

      // Log events for each revoked invitation
      const eventInserts = revokedInvitations.map(invitation => ({
        guestInvitationId: invitation.id,
        eventType: 'REVOKED' as const,
        occurredAt: new Date(),
        actorId: revokedBy.attributes.value,
        metadata: {
          email: invitation.email,
        },
        createdBy: revokedBy.attributes.value,
        updatedBy: revokedBy.attributes.value,
      }));

      await trx.insertInto('identity.guest_invitation_events').values(eventInserts).execute();

      // Enrich and return the revoked invitations
      const enrichedInvitations = await Promise.all(
        revokedInvitations.map(async invitation => this.enrichGuestInvitationData(invitation, trx)),
      );
      return enrichedInvitations;
    });
  }

  async getGuestInvitationsById(ids: UUID[], tenantId: UUID): Promise<GetGuestInvitationById[] | []> {
    const stringifiedIds = ids.map(id => id.attributes.value);
    const guestInvitations = await this._client
      .selectFrom('identity.guest_invitations')
      .where('id', 'in', stringifiedIds)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .select(['acceptedAt', 'accountExpiresAt', 'email', 'id', 'linkExpiresAt', 'revokedAt'])
      .execute();

    if (guestInvitations.length === 0) return [];

    const formattedInvitations: GetGuestInvitationById[] = guestInvitations.map(invitation => ({
      id: new UUID(invitation.id),
      email: invitation.email,
      linkExpiresAt: invitation.linkExpiresAt.toISOString(),
      accountExpiresAt: invitation.accountExpiresAt.toISOString(),
      acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
      revokedAt: invitation.revokedAt?.toISOString() ?? null,
    }));
    return formattedInvitations;
  }

  async deleteGuestInvitations(ids: UUID[], deletedBy: UUID, tenantId: UUID): Promise<void> {
    if (ids.length === 0) return;

    await this._client.transaction().execute(async trx => {
      // Convert to primitive id strings
      const stringIds = ids.map(id => id.attributes.value);

      // Update invitations and return all affected ids so we can detect missing ones
      const updatedRows = await trx
        .updateTable('identity.guest_invitations')
        .set({
          isDeleted: true,
          updatedBy: deletedBy.attributes.value,
          updatedAt: new Date(),
        })
        .where('id', 'in', stringIds)
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDeleted', '=', false)
        .returning('id')
        .execute();

      const updatedIds = updatedRows.map(r => r.id as string);

      // If nothing was updated, treat as not found
      if (updatedIds.length === 0) {
        throw new NotFoundError(`One or more guest invitations not found`);
      }

      // If some requested ids were not updated, surface which ones are missing
      const updatedSet = new Set(updatedIds);
      const missing = stringIds.filter(sid => !updatedSet.has(sid));
      if (missing.length > 0) {
        throw new NotFoundError(`Guest invitations not found: ${missing.join(', ')}`);
      }

      // Only mark events for invitations that were actually updated
      await trx
        .updateTable('identity.guest_invitation_events')
        .set({ isDeleted: true, updatedBy: deletedBy.attributes.value, updatedAt: new Date() })
        .where('guestInvitationId', 'in', updatedIds)
        .execute();
    });
  }

  async markEmailTokenVerified(token: string): Promise<void> {
    await this._client.transaction().execute(async trx => {
      const now = new Date();

      const updatedInvitation = await trx
        .updateTable('identity.guest_invitations')
        .set({
          emailVerificationToken: null,
          updatedAt: now,
        })
        .where('emailVerificationToken', '=', token)
        .where('isDeleted', '=', false)
        .where('revokedAt', 'is', null)
        .where('linkExpiresAt', '>', now)
        .where(eb => eb.or([eb('accountExpiresAt', 'is', null), eb('accountExpiresAt', '>', now)]))
        .returning(['acceptedUserId'])
        .executeTakeFirst();

      // To cross check that invitation was found and updated
      if (updatedInvitation == null) {
        throw new NotFoundError('Guest invitation not found or cannot be verified');
      }
      if (updatedInvitation.acceptedUserId == null) {
        throw new UnprocessableEntityError('This invitation has not been accepted yet.');
      }

      await trx
        .updateTable('identity.users')
        .set({
          isEmailVerified: true,
          updatedAt: now,
        })
        .where('id', '=', updatedInvitation.acceptedUserId)
        .where('isDeleted', '=', false)
        .execute();
    });
  }

  async getGuestInvitationByEmailToken(token: string): Promise<GuestInvitationData | null> {
    const guestInvitation = await this._client
      .selectFrom('identity.guest_invitations')
      .where('emailVerificationToken', '=', token)
      .where('isDeleted', '=', false)
      .selectAll()
      .executeTakeFirst();

    if (!guestInvitation) {
      return null;
    }

    return this.enrichGuestInvitationData(guestInvitation);
  }
}
