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
  InvitationData,
  GuestInvitationData,
} from '@domain/interfaces/invitation-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  BadValueError,
  ConfigurationError,
  ForbiddenError,
  NotFoundError,
  UniqueConstraintViolationError,
  UnprocessableEntityError,
} from '@intterra/errors';
import { randomBytes } from 'crypto';
import { validateIds } from '@intterra/shared-domain/validators';
import type { InvitationNotifier } from '../notifications/invitation-notifier';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { IOauth2Repository, ITenantRepository, IUserRepository } from '@domain/interfaces';
import type { CreateGuestUserDTO } from '@app/dtos';
import type { Group, Role } from '@domain/entities';
import { User } from '@domain/entities';
import excelJs from 'exceljs';

export class InvitationService implements IInvitationService {
  private readonly baseUrl: string;

  constructor(
    private readonly invitationRepo: IInvitationRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
    private readonly invitationNotifier: InvitationNotifier,
    private readonly authz: IAuthorizationService,
    private readonly externalAuthRepository: IOauth2Repository,
    private readonly userRepo: IUserRepository,
    private readonly tenantRepo: ITenantRepository,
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

    const guestInvitations: GuestInvitation[] = [];
    const invitationUrls: Array<{ email: string; url: string }> = [];

    // Prepare batch create items (generate tokens for each email)
    const createItems = payload.emails.map(email => {
      const token = randomBytes(32).toString('hex');
      // store url mapping now (will be consistent with created items via token)
      invitationUrls.push({ email, url: `${this.baseUrl}/guest-invite/${token}` });
      return {
        type: 'create' as const,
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
      };
    });

    // Persist all guest invitations in a single batch call
    const created: GuestInvitationData[] = await this.invitationRepo.saveMany(createItems);

    // created contains the newly created guest invitations; prepare emails and the response
    const emailPromises: Array<Promise<unknown>> = [];
    for (const g of created) {
      // map created items to the service-level GuestInvitation[] for the response
      guestInvitations.push(g as unknown as GuestInvitation);

      if (g.token && g.email) {
        const url = `${this.baseUrl}/guest-invite/${g.token}`;
        emailPromises.push(
          this.invitationNotifier
            .sendGuestInvitation({
              email: g.email,
              link: url,
              linkExpiresAt: new Date(payload.linkExpiresAt),
            })
            .catch((error: unknown) => {
              console.error(`Failed to send invitation email to ${g.email}:`, error);
              const errorMessage = error instanceof Error ? error.message : 'Unknown error';
              return { email: g.email, error: errorMessage };
            }),
        );
      }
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
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitation`,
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
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitation`,
    });
    const invitations = await Promise.all(
      invitationIds.map(async id => this.invitationRepo.getInvitationById(id)),
    );
    validateIds(invitationIds, invitations, 'Invitations');

    await this.invitationRepo.deleteInvitations(invitationIds, tenantId);
  }

  async getGuestInvitationByToken(
    token: string,
  ): Promise<{ token: string; email: string; agency: string } | null> {
    const linkDetails = await this.invitationRepo.getGuestInvitationByToken(token);

    if (linkDetails === null) {
      return null;
    }

    return {
      token: linkDetails.token,
      email: linkDetails.email,
      agency: linkDetails.agency,
    };
  }

  async acceptGuestInvitation(token: string, payload: CreateGuestUserDTO): Promise<void> {
    const enrichedInvitation = await this.invitationRepo.verifyGuestTokenAndGetDetails(token);
    if (enrichedInvitation === null) {
      throw new NotFoundError(
        'The invitation link you clicked is not valid or has been corrupted.',
      );
    }

    if (enrichedInvitation.email !== payload.email) {
      throw new BadValueError('The email provided does not match the invitation email.');
    }

    if (enrichedInvitation.linkExpiresAt < new Date()) {
      throw new UnprocessableEntityError(
        'This invitation link has expired and is no longer valid.',
      );
    }

    if (enrichedInvitation.acceptedAt !== null) {
      throw new UnprocessableEntityError(
        'This invitation link has already been used to create an account.',
      );
    }

    if (enrichedInvitation.revokedAt !== null) {
      throw new ForbiddenError('This invitation link has been revoked.');
    }

    const userByEmail = await this.userRepo.getByEmail(payload.email);
    if (userByEmail) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    const userByUserName = await this.userRepo.getByUsername(payload.username);
    if (userByUserName) {
      throw new UniqueConstraintViolationError(
        `User with username ${payload.username} already exists`,
      );
    }

    //Verify if the env variable is set for email verification base url AGENCY_URL
    const emailVerificationBaseUrl = process.env.AGENCY_URL;
    if (emailVerificationBaseUrl === undefined || emailVerificationBaseUrl === null) {
      throw new ConfigurationError('AGENCY URL environment variable is required');
    }

    const roles: Role[] = [];
    const rolePromises = enrichedInvitation.roles.map(async role =>
      this.roleRepo.getRoleById(enrichedInvitation.tenantId, role.id),
    );
    const roleResults = await Promise.all(rolePromises);
    roleResults.forEach(role => {
      if (role) {
        roles.push(role.role);
      }
    });

    const groups: Group[] = [];
    const groupPromises = enrichedInvitation.groups.map(async group =>
      this.groupRepo.getById(group.id),
    );
    const groupResults = await Promise.all(groupPromises);
    groupResults.forEach(group => {
      if (group) {
        groups.push(group);
      }
    });

    let isExternalUserCreated = false;
    let externalAuthUserId: UUID | undefined;
    let createdUser: User | undefined;
    const emailVerificationToken = randomBytes(32).toString('hex');
    try {
      const tenantDetails = await this.tenantRepo.getById(enrichedInvitation.tenantId);
      if (tenantDetails === null) {
        throw new NotFoundError(`Tenant not found in the system`);
      }
      if (tenantDetails.attributes.externalAuthId === null) {
        throw new NotFoundError(`External Auth Tenant ID not found`);
      }
      // Create external auth user
      const externalauthUser = await this.externalAuthRepository.createAuthExternalUser({
        email: payload.email,
        password: payload.password,
        firstName: payload.firstName,
        lastName: payload.lastName,
        tenantId: tenantDetails.attributes.externalAuthId,
      });
      isExternalUserCreated = true;
      externalAuthUserId = externalauthUser.authId;

      createdUser = User.create(
        {
          authId: externalauthUser.authId,
          tenantId: enrichedInvitation.tenantId,
          firstName: payload.firstName,
          lastName: payload.lastName,
          email: payload.email,
          username: payload.username,
          ...(payload.phoneNumber != null && {
            phoneNumber: payload.phoneNumber,
          }),
          middleName: null,
          isActive: true,
          emailVerified: false,
        },
        roles,
        enrichedInvitation.createdBy,
        enrichedInvitation.createdBy,
      );

      if (groups.length > 0) {
        createdUser.setGroups(groups);
      }

      await this.userRepo.save(createdUser);

      // Mark invitation as accepted
      await this.invitationRepo.markGuestInvitationAsAccepted(
        enrichedInvitation.id,
        createdUser.id,
        new Date(),
        emailVerificationToken,
      );

      try {
        // Now we need to send an email verification mail to the user
        await this.invitationNotifier.sendGuestUserEmailVerification({
          email: createdUser.attributes.email,
          link: `${process.env.AGENCY_URL}/verify-guest-email?token=${emailVerificationToken}`,
        });
      } catch (error) {
        console.error('Failed to send email verification:', error);
      }
    } catch (error) {
      if (isExternalUserCreated && externalAuthUserId != null) {
        // Delete the user from FusionAuth as well
        await this.externalAuthRepository.deleteAuthExternalUser(externalAuthUserId);
      }
      if (createdUser) {
        // Roll back the internal user record on failure
        await this.userRepo.delete(createdUser.id);
      }
      throw new Error(
        `Failed to accept invitation: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  async getInvitationById(
    id: UUID,
    principal: Principal,
    tenantId: UUID,
  ): Promise<UserInvitationDetails | null> {
    await this.authz.enforceOrThrow(principal, 'invitation:read', {
      kind: 'invitation',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/invitation/:id`,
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
    await this.authz.enforceOrThrow(principal, 'guest-invitation:read', {
      kind: 'guest-invitation',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/guest-invitation/:id`,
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
    await this.authz.enforceOrThrow(principal, 'guest-invitation:revoke', {
      kind: 'guest-invitation',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/guest-invitation/revoke`,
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

  async extendGuestInvitationExpiry(
    ids: UUID[],
    newExpiry: Date,
    principal: Principal,
    tenantId: UUID,
  ): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'guest-invitation:update', {
      kind: 'guest-invitation',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/guest-invitation`,
    });

    const guestInvitations = await this.invitationRepo.getGuestInvitationsById(ids, tenantId);

    if (ids.length !== guestInvitations.length) {
      throw new NotFoundError(
        'One or more Guest Invitations not found for the provided IDs or does not belong to your tenant.',
      );
    }

    // validate each invitation's current link expiry
    for (const invitation of guestInvitations) {
      if (newExpiry.getTime() <= new Date(invitation.linkExpiresAt).getTime()) {
        throw new BadValueError(
          `New link expiry date must be later than the current link expiry for ${invitation.email}`,
        );
      }
      if (invitation.revokedAt !== null) {
        throw new ForbiddenError(
          `Cannot extend link expiry for revoked invitation ${invitation.email}`,
        );
      }
      if (invitation.acceptedAt !== null) {
        throw new UnprocessableEntityError(
          `Cannot extend link expiry for already accepted invitation ${invitation.email}`,
        );
      }
      if (
        invitation.accountExpiresAt !== null &&
        invitation.accountExpiresAt < newExpiry.toISOString()
      ) {
        throw new UnprocessableEntityError(
          `New link expiry date cannot be later than account expiry for ${invitation.email}`,
        );
      }
    }

    // Use saveMany to batch-update link expiry for guest invitations
    const updateItems = ids.map(id => ({
      type: 'update' as const,
      id,
      patch: {
        linkExpiresAt: newExpiry,
        updatedBy: principal.userId,
      },
    }));

    await this.invitationRepo.saveMany(updateItems);
  }

  async deleteGuestInvitation(id: UUID, principal: Principal, tenantId: UUID): Promise<void> {
    await this.authz.enforceOrThrow(principal, 'guest-invitation:delete', {
      kind: 'guest-invitation',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/guest-invitation/delete`,
    });

    const existingInvitation = await this.invitationRepo.getGuestInvitationById(id, tenantId);

    if (!existingInvitation) {
      throw new NotFoundError('Guest invitation not found or does not belong to the tenant');
    }

    await this.invitationRepo.deleteGuestInvitation(id, principal.userId, tenantId);
  }

  async acceptInvitation(
    token: string,
    principal: Principal,
    resolvedTenantId: UUID,
  ): Promise<void> {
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
      tenant: tenantId,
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
      tenant: resolvedTenantId,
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
        id: invitation.id.attributes.value,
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
        acceptedUserId: invitation.acceptedUserId ? invitation.acceptedUserId.attributes.value : '',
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
        roles: invitation.roles.map(role => roleMap.get(role.id.attributes.value)).join(', '),
        groups: invitation.groups.map(group => groupMap.get(group.id.attributes.value)).join(', '),
      });
    });

    // Generate buffer
    const result = await workbook.xlsx.writeBuffer();
    return Buffer.isBuffer(result) ? result : Buffer.from(result as ArrayBuffer);
  }
}
