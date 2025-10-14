import type {
  IInvitationService,
  CreateInvitationLinkPayload,
  InvitationLinkResponse,
  CreateGuestInvitationPayload,
  GuestInvitationResponse,
  GuestInvitationServiceQuery,
  GuestInvitationServiceResponse,
  UserInvitationServiceResponse,
  UserInvitationDetails,
  GuestInvitation,
} from '@domain/interfaces/invitation-service';
import type {
  IInvitationRepository,
  UserInvitationRepoQuery,
} from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  BadValueError,
  ConfigurationError,
  UniqueConstraintViolationError,
} from '@intterra/errors';
import { randomBytes } from 'crypto';
import { validateIds } from '@intterra/shared-domain/validators';
import type { InvitationNotifier } from '../notifications/invitation-notifier';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class InvitationService implements IInvitationService {
  private readonly baseUrl: string;

  constructor(
    private readonly invitationRepo: IInvitationRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly invitationNotifier: InvitationNotifier,
    private readonly authz: IAuthorizationService,
  ) {
    const baseUrl = process.env.INVITATION_BASE_URL;
    if (baseUrl === undefined || baseUrl === null || baseUrl === '') {
      throw new ConfigurationError('INVITATION_BASE_URL environment variable is required');
    }
    this.baseUrl = baseUrl;
  }

  async createInvitationLink(
    payload: CreateInvitationLinkPayload,
  ): Promise<InvitationLinkResponse> {
    const tenantId = new UUID(payload.tenantId);
    if (payload.roleIds.length === 0) {
      throw new BadValueError('At least one role must be assigned to the invitation');
    }
    if (payload.groupIds.length === 0) {
      throw new BadValueError('At least one group must be assigned to the invitation');
    }
    // validate expiresAt. It should be a future date.
    const expiresAt = new Date(payload.expiresAt);
    if (isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new BadValueError('Expiring date must be a valid future date');
    }

    const roles = await Promise.all(
      payload.roleIds.map(async roleId => this.roleRepo.getRoleById(tenantId, roleId)),
    );
    validateIds(payload.roleIds, roles, 'Roles');

    const groups = await Promise.all(
      payload.groupIds.map(async groupId => this.groupRepo.getById(groupId)),
    );
    validateIds(payload.groupIds, groups, 'Groups');

    // Generate a unique token
    const token = randomBytes(32).toString('hex');

    // Create the invitation
    const invitation = await this.invitationRepo.createInvitation({
      tenantId,
      purpose: payload.purpose,
      token,
      targetAudience: payload.targetAudience,
      expiresAt: new Date(payload.expiresAt),
      createdBy: new UUID(payload.createdBy),
      updatedBy: new UUID(payload.updatedBy),
      roleIds: payload.roleIds,
      groupIds: payload.groupIds,
    });

    // Generate the invitation URL
    const invitationUrl = `${this.baseUrl}/invite/${token}`;

    return {
      invitationData: invitation,
      invitationUrl,
    };
  }

  async createGuestInvitations(
    payload: CreateGuestInvitationPayload,
  ): Promise<GuestInvitationResponse> {
    const tenantId = new UUID(payload.tenantId);
    if (payload.roleIds.length === 0) {
      throw new BadValueError('At least one role must be assigned to guest invitations');
    }

    if (payload.groupIds.length === 0) {
      throw new BadValueError('At least one group must be assigned to guest invitations');
    }

    const roles = await Promise.all(
      payload.roleIds.map(async roleId => this.roleRepo.getRoleById(tenantId, roleId)),
    );
    validateIds(payload.roleIds, roles, 'Roles');

    // Validate groups if provided
    const groups = await Promise.all(
      payload.groupIds.map(async groupId => this.groupRepo.getById(groupId)),
    );
    validateIds(payload.groupIds, groups, 'Groups');

    // Check for existing active invitations
    const duplicateEmails: string[] = [];
    for (const email of payload.emails) {
      const activeInvitations = await this.invitationRepo.getActiveGuestInvitationsByEmail(
        tenantId,
        email,
      );
      if (activeInvitations.length > 0) {
        duplicateEmails.push(email);
      }
    }
    if (duplicateEmails.length > 0) {
      throw new UniqueConstraintViolationError(
        `Active invitations already exist for: ${duplicateEmails.join(', ')}`,
      );
    }

    const linkExpiry = new Date(payload.linkExpiresAt);
    if (isNaN(linkExpiry.getTime()) || linkExpiry <= new Date()) {
      throw new BadValueError('Link expiry date must be a valid future date');
    }

    const accountExpiry = new Date(payload.accountExpiresAt);
    if (isNaN(accountExpiry.getTime()) || accountExpiry <= new Date()) {
      throw new BadValueError('Account expiry date must be a valid future date');
    }

    const guestInvitations = [];
    const invitationUrls = [];
    const emailPromises = [];

    // Create invitation for each email
    for (const email of payload.emails) {
      // Generate a unique token
      const token = randomBytes(32).toString('hex');

      // Create the guest invitation
      const guestInvitation = await this.invitationRepo.createGuestInvitation({
        tenantId,
        email,
        token,
        linkExpiresAt: new Date(payload.linkExpiresAt),
        accountExpiresAt: new Date(payload.accountExpiresAt),
        purpose: payload.purpose,
        createdBy: new UUID(payload.createdBy),
        updatedBy: new UUID(payload.updatedBy),
        roleIds: payload.roleIds,
        groupIds: payload.groupIds,
      });

      // Generate the invitation URL
      const invitationUrl = `${this.baseUrl}/guest-invite/${token}`;

      guestInvitations.push(guestInvitation);
      invitationUrls.push({ email, url: invitationUrl });

      // Prepare email sending promise (don't await yet)
      emailPromises.push(
        this.invitationNotifier
          .sendGuestInvitation({
            email,
            link: invitationUrl,
            linkExpiresAt: new Date(payload.linkExpiresAt),
          })
          .catch((error: unknown) => {
            console.error(`Failed to send invitation email to ${email}:`, error);
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            return { email, error: errorMessage };
          }),
      );
    }

    // Send all emails concurrently
    await Promise.allSettled(emailPromises);

    return {
      guestInvitations,
      invitationUrls,
    };
  }

  async getGuestInvitations(
    query: GuestInvitationServiceQuery,
  ): Promise<GuestInvitationServiceResponse> {
    const repoQuery = {
      tenantId: query.tenantId,
      pagination: {
        page: query.pagination.page,
        limit: query.pagination.limit,
        offset: (query.pagination.page - 1) * query.pagination.limit,
      },
      ...(query.filters && { filters: query.filters }),
      ...(query.sort && { sort: query.sort }),
      ...(query.search != null && { search: query.search }),
    };

    const result = await this.invitationRepo.getGuestInvitations(repoQuery);

    return {
      guestInvitations: result.guestInvitations.map(invitation => ({
        id: invitation.id,
        tenantId: invitation.tenantId,
        email: invitation.email,
        token: invitation.token,
        linkExpiresAt: invitation.linkExpiresAt,
        accountExpiresAt: invitation.accountExpiresAt,
        purpose: invitation.purpose,
        acceptedAt: invitation.acceptedAt,
        acceptedUserId: invitation.acceptedUserId,
        revokedAt: invitation.revokedAt,
        revokedBy: invitation.revokedBy,
        createdAt: invitation.createdAt,
        updatedAt: invitation.updatedAt,
        createdBy: invitation.createdBy,
        updatedBy: invitation.updatedBy,
        isDeleted: invitation.isDeleted,
        roles: invitation.roles,
        groups: invitation.groups,
      })),
      pagination: {
        total: result.total,
        page: query.pagination.page,
        limit: query.pagination.limit,
      },
      analytics: result.analytics,
    };
  }

  async getUserInvitations(query: UserInvitationRepoQuery): Promise<UserInvitationServiceResponse> {
    const repoQuery = {
      tenantId: query.tenantId,
      pagination: {
        page: query.pagination.page,
        limit: query.pagination.limit,
        offset: (query.pagination.page - 1) * query.pagination.limit,
      },
      ...(query.filters && { filters: query.filters }),
      ...(query.sort && { sort: query.sort }),
      ...(query.search != null && { search: query.search }),
    };

    const result = await this.invitationRepo.getUserInvitations(repoQuery);

    return {
      userInvitations: result.userInvitations.map(invitation => ({
        id: invitation.id,
        tenantId: invitation.tenantId,
        purpose: invitation.purpose,
        token: invitation.token,
        targetAudience: invitation.targetAudience,
        expiresAt: invitation.expiresAt,
        revokedAt: invitation.revokedAt,
        revokedBy: invitation.revokedBy,
        lastUsedAt: invitation.lastUsedAt,
        createdAt: invitation.createdAt,
        roles: invitation.roles,
        groups: invitation.groups,
      })),
      pagination: {
        total: result.total,
        page: query.pagination.page,
        limit: query.pagination.limit,
      },
      analytics: result.analytics,
    };
  }

  // Extend expiration for multiple invitations for normal users
  async extendInvitationExpiration(
    newExpiresAt: Date,
    invitationIds: UUID[],
    principal: Principal,
  ): Promise<void> {
    // Ensure expiration date is in the future
    const newExpiryDate = new Date(newExpiresAt);
    if (newExpiryDate.getTime() <= Date.now()) {
      throw new BadValueError('New expiration date must be in the future');
    }

    const invitations = await Promise.all(
      invitationIds.map(async id => this.invitationRepo.getInvitationById(id)),
    );
    validateIds(invitationIds, invitations, 'Invitations');

    // Ensure we’re only extending, never shortening, the expiration date
    const hasShortening = invitations.some(
      inv => (inv && inv.expiresAt.getTime() > newExpiryDate.getTime()) ?? false,
    );
    if (hasShortening) {
      throw new BadValueError('New expiration date must not be earlier than current expiration');
    }

    await this.invitationRepo.extendInvitationExpiration(newExpiryDate, invitationIds, principal);
  }

  async revokeInvitations(
    invitationIds: UUID[],
    tenantId: UUID,
    principal: Principal,
  ): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'invitation:revoke', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/users/invitations`,
    });
    const invitations = await Promise.all(
      invitationIds.map(async id => this.invitationRepo.getInvitationById(id)),
    );
    validateIds(invitationIds, invitations, 'Invitations');

    await this.invitationRepo.revokeInvitations(invitationIds, tenantId, principal.userId);
  }

  async deleteInvitations(
    invitationIds: UUID[],
    tenantId: UUID,
    principal: Principal,
  ): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'invitation:delete', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/users/invitations`,
    });
    const invitations = await Promise.all(
      invitationIds.map(async id => this.invitationRepo.getInvitationById(id)),
    );
    validateIds(invitationIds, invitations, 'Invitations');

    await this.invitationRepo.deleteInvitations(invitationIds, tenantId);
  }

  async getInvitationById(
    id: UUID,
    principal: Principal,
    tenantId: UUID,
  ): Promise<UserInvitationDetails | null> {
    await this.authz.enforceOrThrow(principal, 'invitation:read', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitations/users`,
    });
    const invitation = await this.invitationRepo.getInvitationWithUsages(id, tenantId);
    if (invitation === null) {
      return null;
    }

    return invitation;
  }

  async getGuestInvitationById(
    id: UUID,
    principal: Principal,
    tenantId: UUID,
  ): Promise<GuestInvitation | null> {
    await this.authz.enforceOrThrow(principal, 'invitation:read', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitations/guests`,
    });
    const invitation = await this.invitationRepo.getGuestInvitationById(id, tenantId);
    if (!invitation) {
      return null;
    }

    return invitation;
  }

  async revokeGuestInvitation(
    invitationIds: UUID[],
    principal: Principal,
    tenantId: UUID,
  ): Promise<GuestInvitation[]> {
    await this.authz.enforceOrThrow(principal, 'invitation:revoke', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitations/guests/revoke`,
    });
    const revokedInvitations = await this.invitationRepo.revokeGuestInvitation(
      invitationIds,
      principal.userId,
      tenantId,
    );

    if (revokedInvitations.length === 0) {
      throw new BadValueError('No invitations were revoked. Please check the provided IDs.');
    }
    return revokedInvitations;
  }
}
