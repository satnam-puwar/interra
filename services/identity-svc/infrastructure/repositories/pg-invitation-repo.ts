import type { Kysely, Selectable } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import type {
  IInvitationRepository,
  CreateInvitationData,
  InvitationData,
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
}
