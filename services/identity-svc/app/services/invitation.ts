import type {
  IInvitationService,
  CreateInvitationLinkPayload,
  InvitationLinkResponse,
  CreateGuestInvitationPayload,
  GuestInvitationResponse,
} from '@domain/interfaces/invitation-service';
import type { IInvitationRepository } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError, UniqueConstraintViolationError } from '@intterra/errors';
import { randomBytes } from 'crypto';
import { validateIds } from '@intterra/shared-domain/validators';
import type { InvitationNotifier } from '../notifications/invitation-notifier';

export class InvitationService implements IInvitationService {
  private readonly baseUrl: string;

  constructor(
    private readonly invitationRepo: IInvitationRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly invitationNotifier: InvitationNotifier,
  ) {
    const baseUrl = process.env['INVITATION-BASE-URL'];
    if (baseUrl === undefined || baseUrl === null || baseUrl === '') {
      throw new ConfigurationError('INVITATION-BASE-URL environment variable is required');
    }
    this.baseUrl = baseUrl;
  }

  async createInvitationLink(
    payload: CreateInvitationLinkPayload,
  ): Promise<InvitationLinkResponse> {
    const tenantId = new UUID(payload.tenantId);

    // Validate roles if provided
    if (payload.roleIds && payload.roleIds.length > 0) {
      const roles = await Promise.all(
        payload.roleIds.map(async roleId => this.roleRepo.getRoleById(tenantId, roleId)),
      );
      validateIds(payload.roleIds, roles, 'Roles');
    }

    // Validate groups if provided
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groups = await Promise.all(
        payload.groupIds.map(async groupId => this.groupRepo.getById(groupId)),
      );
      validateIds(payload.groupIds, groups, 'Groups');
    }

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

    // Validate roles if provided
    if (payload.roleIds && payload.roleIds.length > 0) {
      const roles = await Promise.all(
        payload.roleIds.map(async roleId => this.roleRepo.getRoleById(tenantId, roleId)),
      );
      validateIds(payload.roleIds, roles, 'Roles');
    }

    // Validate groups if provided
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groups = await Promise.all(
        payload.groupIds.map(async groupId => this.groupRepo.getById(groupId)),
      );
      validateIds(payload.groupIds, groups, 'Groups');
    }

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
}
