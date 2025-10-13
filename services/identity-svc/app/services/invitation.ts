import type {
  IInvitationService,
  CreateInvitationLinkPayload,
  InvitationLinkResponse,
  CreateGuestInvitationPayload,
  GuestInvitationResponse,
  GuestInvitationServiceQuery,
  GuestInvitationServiceResponse,
  UserInvitationServiceResponse,
} from '@domain/interfaces/invitation-service';
import type {
  GuestInvitationData,
  IInvitationRepository,
  InvitationData,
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
import excelJs from 'exceljs';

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
    // validate expiresAt. It should be a future date.
    const expiresAt = new Date(payload.expiresAt);
    if (isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new BadValueError('Expiring date must be a valid future date');
    }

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

  async acceptInvitation(
    token: string,
    principal: Principal,
    resolvedTenantId: UUID,
  ): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'invitation:read', {
      kind: 'invitation',
      tenant: resolvedTenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${resolvedTenantId.attributes.value}/users/invitations`,
    });
    const invitation = await this.invitationRepo.getUserInvitationByToken(token);
    if (invitation === null) {
      throw new BadValueError('The invitation token is invalid or has been corrupted.');
    }
    if (invitation.revokedAt !== null) {
      throw new BadValueError('This invitation has been revoked.');
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      throw new BadValueError('This invitation has expired.');
    }

    if (
      (invitation.targetAudience === 'MY_AGENCY_USERS' &&
        invitation.tenantId !== resolvedTenantId.attributes.value) ||
      (invitation.targetAudience === 'EXTERNAL_INTERRA_USERS' &&
        invitation.tenantId === resolvedTenantId.attributes.value)
    ) {
      throw new BadValueError('This invitation is not valid for your agency.');
    }

    // Now we need to update the lastUsedAt column of invitation
    await this.invitationRepo.updateLastUsed(new UUID(invitation.id));

    // Now we need to create a record in invitation usage table
    await this.invitationRepo.createInvitationUsageRecord(
      new UUID(invitation.id),
      principal.userId,
    );

    // Now we need to assign roles and groups to the user
    if (invitation.roleIds !== null && invitation.roleIds.length > 0) {
      const roleIds = invitation.roleIds.map(role => role);
      await this.invitationRepo.assignRolesToUser(principal.userId, roleIds);
    }
    if (invitation.groupIds !== null && invitation.groupIds.length > 0) {
      const groupIds = invitation.groupIds.map(group => group);
      await this.invitationRepo.assignGroupsToUser(principal.userId, groupIds);
    }
  }

  async exportInvitationsToExcel(tenantId: UUID, principal: Principal): Promise<Buffer> {
    await this.authz.enforceOrThrow(principal, 'invitation:export', {
      kind: 'invitation',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/users/invitations`,
    });
    const invitationData = (await this.invitationRepo.getAllInvitationsForTenant(
      tenantId,
      'user',
    )) as InvitationData[];
    if (invitationData.length === 0) {
      throw new BadValueError('No invitations found for the specified tenant.');
    }

    // Get all the roles and group for this tenant to decorate the export data. Also this will save us from making multiple calls to DB later.
    const [roles, groups] = await Promise.all([
      this.roleRepo.getRolesByTenant(tenantId),
      this.groupRepo.getByTenantId(tenantId),
    ]);

    // Map role and group IDs to their names for easier lookup
    const roleMap = new Map(roles.map(role => [role.id.attributes.value, role.attributes.name]));
    const groupMap = new Map(
      groups.map(group => [group.id.attributes.value, group.attributes.name]),
    );

    // Using exceljs to create an Excel file
    const workbook = new excelJs.Workbook();
    const worksheet = workbook.addWorksheet('Invitations');

    // Define columns
    worksheet.columns = [
      { header: 'ID', key: 'id', width: 36 },
      { header: 'Purpose', key: 'purpose', width: 20 },
      { header: 'Token', key: 'token', width: 64 },
      { header: 'Target Audience', key: 'targetAudience', width: 20 },
      { header: 'Expires At', key: 'expiresAt', width: 20 },
      { header: 'Revoked At', key: 'revokedAt', width: 20 },
      { header: 'Last Used At', key: 'lastUsedAt', width: 20 },
      { header: 'Created At', key: 'createdAt', width: 20 },
      { header: 'Updated At', key: 'updatedAt', width: 20 },
      { header: 'Roles', key: 'roles', width: 50 },
      { header: 'Groups', key: 'groups', width: 50 },
    ];

    // Add rows
    invitationData.forEach(invitation => {
      worksheet.addRow({
        id: invitation.id,
        purpose: invitation.purpose,
        token: invitation.token,
        targetAudience: invitation.targetAudience,
        expiresAt:
          invitation.expiresAt.getDate() +
          '/' +
          (invitation.expiresAt.getMonth() + 1) +
          '/' +
          invitation.expiresAt.getFullYear(),
        revokedAt: invitation.revokedAt
          ? invitation.revokedAt.getDate() +
            '/' +
            (invitation.revokedAt.getMonth() + 1) +
            '/' +
            invitation.revokedAt.getFullYear()
          : '',
        lastUsedAt: invitation.lastUsedAt
          ? invitation.lastUsedAt.getDate() +
            '/' +
            (invitation.lastUsedAt.getMonth() + 1) +
            '/' +
            invitation.lastUsedAt.getFullYear()
          : '',
        createdAt:
          invitation.createdAt.getDate() +
          '/' +
          (invitation.createdAt.getMonth() + 1) +
          '/' +
          invitation.createdAt.getFullYear(),
        updatedAt:
          invitation.updatedAt.getDate() +
          '/' +
          (invitation.updatedAt.getMonth() + 1) +
          '/' +
          invitation.updatedAt.getFullYear(),
        roles: invitation.roleIds.map(roleId => roleMap.get(roleId.attributes.value)).join(', '),
        groups: invitation.groupIds
          .map(groupId => groupMap.get(groupId.attributes.value))
          .join(', '),
      });
    });

    // Generate buffer
    const result = await workbook.xlsx.writeBuffer();
    return Buffer.isBuffer(result) ? result : Buffer.from(result as ArrayBuffer);
  }

  async exportGuestInvitationsToExcel(
    resolvedTenantId: UUID,
    principal: Principal,
  ): Promise<Buffer> {
    await this.authz.enforceOrThrow(principal, 'invitation:export', {
      kind: 'invitation',
      tenant: resolvedTenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${resolvedTenantId.attributes.value}/users/invitations`,
    });
    const invitationData = (await this.invitationRepo.getAllInvitationsForTenant(
      resolvedTenantId,
      'guest',
    )) as GuestInvitationData[];
    if (invitationData.length === 0) {
      throw new BadValueError('No guest invitations found for the specified tenant.');
    }

    // Get all the roles and group for this tenant to decorate the export data. Also this will save us from making multiple calls to DB later.
    const [roles, groups] = await Promise.all([
      this.roleRepo.getRolesByTenant(resolvedTenantId),
      this.groupRepo.getByTenantId(resolvedTenantId),
    ]);

    // Map role and group IDs to their names for easier lookup
    const roleMap = new Map(roles.map(role => [role.id.attributes.value, role.attributes.name]));
    const groupMap = new Map(
      groups.map(group => [group.id.attributes.value, group.attributes.name]),
    );

    // Using exceljs to create an Excel file
    const workbook = new excelJs.Workbook();
    const worksheet = workbook.addWorksheet('Guest Invitations');

    // Define columns
    worksheet.columns = [
      { header: 'ID', key: 'id', width: 36 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Purpose', key: 'purpose', width: 20 },
      { header: 'Token', key: 'token', width: 64 },
      { header: 'Link Expires At', key: 'linkExpiresAt', width: 20 },
      { header: 'Account Expires At', key: 'accountExpiresAt', width: 20 },
      { header: 'Accepted At', key: 'acceptedAt', width: 20 },
      { header: 'Accepted User ID', key: 'acceptedUserId', width: 36 },
      { header: 'Revoked At', key: 'revokedAt', width: 20 },
      { header: 'Created At', key: 'createdAt', width: 20 },
      { header: 'Updated At', key: 'updatedAt', width: 20 },
      { header: 'Roles', key: 'roles', width: 50 },
      { header: 'Groups', key: 'groups', width: 50 },
    ];

    // Add rows
    invitationData.forEach(invitation => {
      worksheet.addRow({
        id: invitation.id,
        email: invitation.email,
        purpose: invitation.purpose,
        token: invitation.token,
        linkExpiresAt:
          invitation.linkExpiresAt.getDate() +
          '/' +
          (invitation.linkExpiresAt.getMonth() + 1) +
          '/' +
          invitation.linkExpiresAt.getFullYear(),
        accountExpiresAt:
          invitation.accountExpiresAt.getDate() +
          '/' +
          (invitation.accountExpiresAt.getMonth() + 1) +
          '/' +
          invitation.accountExpiresAt.getFullYear(),
        acceptedAt: invitation.acceptedAt
          ? invitation.acceptedAt.getDate() +
            '/' +
            (invitation.acceptedAt.getMonth() + 1) +
            '/' +
            invitation.acceptedAt.getFullYear()
          : '',
        acceptedUserId: invitation.acceptedUserId ?? '',
        revokedAt: invitation.revokedAt
          ? invitation.revokedAt.getDate() +
            '/' +
            (invitation.revokedAt.getMonth() + 1) +
            '/' +
            invitation.revokedAt.getFullYear()
          : '',
        createdAt:
          invitation.createdAt.getDate() +
          '/' +
          (invitation.createdAt.getMonth() + 1) +
          '/' +
          invitation.createdAt.getFullYear(),
        updatedAt:
          invitation.updatedAt.getDate() +
          '/' +
          (invitation.updatedAt.getMonth() + 1) +
          '/' +
          invitation.updatedAt.getFullYear(),
        roles: invitation.roles.map(role => roleMap.get(role.id)).join(', '),
        groups: invitation.groups.map(group => groupMap.get(group.id)).join(', '),
      });
    });

    // Generate buffer
    const result = await workbook.xlsx.writeBuffer();
    return Buffer.isBuffer(result) ? result : Buffer.from(result as ArrayBuffer);
  }
}
