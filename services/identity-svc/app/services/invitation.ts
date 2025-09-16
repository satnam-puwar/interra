import type {
  IInvitationService,
  CreateInvitationLinkPayload,
  InvitationLinkResponse,
  CreateGuestInvitationPayload,
  GuestInvitationResponse,
  GuestInvitationServiceQuery,
  GuestInvitationServiceResponse,
} from '@domain/interfaces/invitation-service';
import type { IInvitationRepository } from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, ConfigurationError } from '@intterra/errors';
import { randomBytes } from 'crypto';
import type { IEmailService } from '@domain/interfaces/email-service';

export class InvitationService implements IInvitationService {
  private readonly baseUrl: string;

  constructor(
    private readonly invitationRepo: IInvitationRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly emailService: IEmailService,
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
    // Validate role IDs if provided
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(roleId));
      const roleResults = await Promise.all(rolePromises);

      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // Validate group IDs if provided
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(groupId));
      const groupResults = await Promise.all(groupPromises);

      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index].attributes.value);
        }
      });

      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
    }

    // Generate a unique token
    const token = randomBytes(32).toString('hex');

    // Create the invitation
    const invitation = await this.invitationRepo.createInvitation({
      tenantId: new UUID(payload.tenantId),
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
    // Validate role IDs if provided
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(roleId));
      const roleResults = await Promise.all(rolePromises);

      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // Validate group IDs if provided
    if (payload.groupIds && payload.groupIds.length > 0) {
      const groupPromises = payload.groupIds.map(async groupId => this.groupRepo.getById(groupId));
      const groupResults = await Promise.all(groupPromises);

      const missingGroupIds: string[] = [];
      groupResults.forEach((group, index) => {
        if (!group) {
          missingGroupIds.push(payload.groupIds![index].attributes.value);
        }
      });

      if (missingGroupIds.length > 0) {
        throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
      }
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
        tenantId: new UUID(payload.tenantId),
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
        this.sendInvitationEmail(email, invitationUrl, new Date(payload.linkExpiresAt)).catch(
          (error: unknown) => {
            console.error(`Failed to send invitation email to ${email}:`, error);
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            return { email, error: errorMessage };
          },
        ),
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
      ...(query.search && { search: query.search }),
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
    };
  }

  private async sendInvitationEmail(
    email: string,
    link: string,
    linkExpiresAt: Date,
  ): Promise<void> {
    const subject = 'Your Intterra Guest Account Invitation';
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
        <h2 style="color: #333;">Intterra Guest Account Invitation</h2>
        <p>You have been invited to access Intterra as a guest user. Please use the following link to complete your registration:</p>
        <div style="text-align: center; margin: 20px 0;">
          <a href="${link}" style="display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Accept Invitation</a>
        </div>
        <p style="color: #666; font-size: 14px;">Or copy and paste this link into your browser:</p>
        <p style="color: #007bff; word-break: break-all;">${link}</p>
        <p style="color: #999; font-size: 12px;">This invitation will expire on ${linkExpiresAt.toLocaleString()}.</p>
      </div>
    `;

    await this.emailService.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }
}
