import type { GuestInvitation, Invitation } from '@domain/entities';
import type { InvitationData, GuestInvitationData } from '@domain/interfaces/invitation-repo';
import type {
  InvitationTargetAudience,
  GuestInvitationResponse,
  GuestInvitationServiceResponse,
  UserInvitationServiceResponse,
  UserInvitationDetails,
} from '@domain/interfaces/invitation-service';

export interface InvitationDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    purpose: string | null;
    token: string;
    invitationUrl: string;
    targetAudience: InvitationTargetAudience;
    expiresAt: string;
    revokedAt: string | null;
    revokedBy: string | null;
    lastUsedAt: string | null;
    roleIds: string[];
    groupIds: string[];
  };
}

export function transformInvitationToDTO(invitation: InvitationData, invitationUrl: string): InvitationDTO {
  return {
    id: invitation.id,
    createdAt: invitation.createdAt.toISOString(),
    updatedAt: invitation.updatedAt.toISOString(),
    createdBy: invitation.createdBy,
    updatedBy: invitation.updatedBy,
    attributes: {
      tenantId: invitation.tenantId,
      purpose: invitation.purpose,
      token: invitation.token,
      invitationUrl,
      targetAudience: invitation.targetAudience,
      expiresAt: invitation.expiresAt.toISOString(),
      revokedAt: invitation.revokedAt?.toISOString() ?? null,
      revokedBy: invitation.revokedBy,
      lastUsedAt: invitation.lastUsedAt?.toISOString() ?? null,
      roleIds: invitation.roleIds.map(id => id.attributes.value),
      groupIds: invitation.groupIds.map(id => id.attributes.value),
    },
  };
}

export interface GuestInvitationDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    email: string;
    token: string;
    linkExpiresAt: string;
    accountExpiresAt: string;
    purpose?: string;
    acceptedAt?: string;
    acceptedUserId?: string;
    revokedAt?: string;
    revokedBy?: string;
    roleIds: string[];
    groupIds: string[];
  };
}

export interface GuestInvitationResponseDTO {
  guestInvitations: GuestInvitationDTO[];
  invitationUrls: { email: string; url: string }[];
}

// Helper functions to get optional values (from the previous answer)
const getOptionalDate = (dateField: Date | undefined | null): string | undefined => {
  return dateField ? dateField.toISOString() : undefined;
};

const getOptionalId = (idField: { attributes: { value: string } } | undefined | null): string | undefined => {
  return idField ? idField.attributes.value : undefined;
};

// New Transformer Function
export function transformGuestInvitationToDTO(guestInvitation: GuestInvitationData): GuestInvitationDTO {
  const purpose = guestInvitation.purpose ?? undefined;
  const acceptedAt = getOptionalDate(guestInvitation.acceptedAt);
  const revokedAt = getOptionalDate(guestInvitation.revokedAt);
  const acceptedUserId = getOptionalId(guestInvitation.acceptedUserId);
  const revokedBy = getOptionalId(guestInvitation.revokedBy);

  return {
    id: guestInvitation.id.attributes.value,
    createdAt: guestInvitation.createdAt.toISOString(),
    updatedAt: guestInvitation.updatedAt.toISOString(),
    createdBy: guestInvitation.createdBy.attributes.value,
    updatedBy: guestInvitation.updatedBy.attributes.value,

    // 👇 FIX: Conditionally build the attributes object
    attributes: {
      tenantId: guestInvitation.tenantId.attributes.value,
      email: guestInvitation.email,
      token: guestInvitation.token,
      linkExpiresAt: guestInvitation.linkExpiresAt.toISOString(),
      accountExpiresAt: guestInvitation.accountExpiresAt.toISOString(),

      roleIds: guestInvitation.roles.map(role => role.id.attributes.value),
      groupIds: guestInvitation.groups.map(group => group.id.attributes.value),

      // Use the spread operator to include properties ONLY if they are defined
      ...(purpose != null && { purpose: purpose }),
      ...(acceptedAt != null && { acceptedAt: acceptedAt }),
      ...(revokedAt != null && { revokedAt: revokedAt }),
      ...(acceptedUserId != null && { acceptedUserId: acceptedUserId }),
      ...(revokedBy != null && { revokedBy: revokedBy }),
    },
  };
}

export function transformGuestInvitationResponseToDTO(response: GuestInvitationResponse): GuestInvitationResponseDTO {
  return {
    guestInvitations: response.guestInvitations.map(transformGuestInvitationToDTO),
    invitationUrls: response.invitationUrls,
  };
}

export interface GuestInvitationListItemDTO {
  id: string;
  attributes: {
    email: string;
    purpose: string | null;
    linkExpiresAt: string;
    accountExpiresAt: string;
    status: 'pending' | 'accepted' | 'revoked' | 'expired';
    acceptedAt: string | null;
    acceptedUserId: string | null;
    revokedAt: string | null;
    revokedBy: string | null;
    roles: Array<{
      id: string;
      name: string;
      description: string | null;
    }>;
    groups: Array<{
      id: string;
      name: string;
      description: string | null;
    }>;
    link: string;
  };
}

export interface GuestInvitationDetailsDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    email: string;
    token: string;
    linkExpiresAt: string;
    accountExpiresAt: string;
    purpose: string | null;
    acceptedAt: string | null;
    acceptedUserId: string | null;
    revokedAt: string | null;
    revokedBy: string | null;
    roles: Array<{
      id: string;
      name: string;
      description: string | null;
    }>;
    groups: Array<{
      id: string;
      name: string;
      description: string | null;
    }>;
  };
}

export interface GuestInvitationListResponseDTO {
  guestInvitations: GuestInvitationListItemDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
  analytics: {
    totalInvitations: number;
    pending: number;
    accepted: number;
    expired: number;
  };
}
export interface UserInvitationsDTO {
  id: string;
  attributes: {
    tenantId: string;
    purpose: string | null;
    token: string;
    targetAudience: InvitationTargetAudience;
    expiresAt: string;
    revokedAt: string | null;
    revokedBy: string | null;
    lastUsedAt: string | null;
    createdAt: string;
    roles: {
      id: string;
      name: string;
      description: string | null;
    }[];
    groups: {
      id: string;
      name: string;
      description: string | null;
    }[];
    link: string;
  };
}

export interface UserInvitationListResponseDTO {
  userInvitations: UserInvitationsDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
  analytics: {
    totalInvitations: number;
    active: number;
    revoked: number;
    expiring: number;
    unused: number;
    expired: number;
    totalUsers: number; // Total number of users who has accepted invitations
  };
}

export function transformGuestInvitationListToDTO(
  response: GuestInvitationServiceResponse,
): GuestInvitationListResponseDTO {
  return {
    guestInvitations: response.guestInvitations.map(invitation => {
      let status: 'pending' | 'accepted' | 'revoked' | 'expired' = 'pending';

      if (invitation.revokedAt) {
        status = 'revoked';
      } else if (invitation.acceptedAt) {
        status = 'accepted';
      } else if (new Date() > invitation.linkExpiresAt) {
        status = 'expired';
      }

      return {
        id: invitation.id.attributes.value,
        attributes: {
          email: invitation.email,
          purpose: invitation.purpose,
          linkExpiresAt: invitation.linkExpiresAt.toISOString(),
          link: `${process.env.INVITATION_BASE_URL}/guest-invite/${invitation.token}`,
          accountExpiresAt: invitation.accountExpiresAt.toISOString(),
          status,
          acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
          acceptedUserId: invitation.acceptedUserId?.attributes.value ?? null,
          revokedAt: invitation.revokedAt?.toISOString() ?? null,
          revokedBy: invitation.revokedBy?.attributes.value ?? null,
          roles: invitation.roles.map(role => ({
            id: role.id.attributes.value,
            name: role.name,
            description: role.description,
          })),
          groups: invitation.groups.map(group => ({
            id: group.id.attributes.value,
            name: group.name,
            description: group.description,
          })),
        },
      };
    }),
    pagination: response.pagination,
    analytics: response.analytics,
  };
}

export function transformUserInvitationListToDTO(
  response: UserInvitationServiceResponse,
): UserInvitationListResponseDTO {
  return {
    userInvitations: response.userInvitations.map(invitation => {
      return {
        id: invitation.id,
        attributes: {
          purpose: invitation.purpose,
          expiresAt: invitation.expiresAt.toISOString(),
          revokedAt: invitation.revokedAt?.toISOString() ?? null,
          revokedBy: invitation.revokedBy,
          lastUsedAt: invitation.lastUsedAt?.toISOString() ?? null,
          createdAt: invitation.createdAt.toISOString(),
          tenantId: invitation.tenantId,
          targetAudience: invitation.targetAudience,
          token: invitation.token,
          roles: invitation.roles.map(role => ({
            id: role.id,
            name: role.name,
            description: role.description,
          })),
          groups: invitation.groups.map(group => ({
            id: group.id,
            name: group.name,
            description: group.description,
          })),
          link: `${process.env.INVITATION_BASE_URL}/invite/${invitation.token}`,
        },
      };
    }),
    pagination: response.pagination,
    analytics: response.analytics,
  };
}

// Invitation details (single) DTO for GET /invitations/:id
export interface InvitationDetailsDTO {
  id: string;
  createdAt: string;
  attributes: {
    tenantId: string;
    purpose: string | null;
    token: string;
    targetAudience: InvitationTargetAudience;
    expiresAt: string;
    revokedAt: string | null;
    lastUsedAt: string | null;
    isDeleted: boolean;
    roles: Array<{ id: string; name: string; description: string | null }>;
    groups: Array<{ id: string; name: string; description: string | null }>;
    analytics: {
      totalUsage: number;
      lastUsedAt: string | null;
      daysLeftToExpire: number | null;
    };
    recentUsages: Array<{ usedAt: string; location: string | null; count: number }>;
  };
}

export function transformIntoInvitationDetailsDTO(invitation: UserInvitationDetails): InvitationDetailsDTO {
  return {
    id: invitation.invitationDetails.id.attributes.value,
    createdAt: new Date(invitation.invitationDetails.createdAt).toISOString(),
    attributes: {
      tenantId: invitation.invitationDetails.tenantId.attributes.value,
      purpose: invitation.invitationDetails.purpose,
      token: invitation.invitationDetails.token,
      targetAudience: invitation.invitationDetails.targetAudience,
      expiresAt: new Date(invitation.invitationDetails.expiresAt).toISOString(),
      revokedAt:
        invitation.invitationDetails.revokedAt != null
          ? new Date(invitation.invitationDetails.revokedAt).toISOString()
          : null,
      lastUsedAt:
        invitation.invitationDetails.lastUsedAt != null
          ? new Date(invitation.invitationDetails.lastUsedAt).toISOString()
          : null,
      isDeleted: invitation.invitationDetails.isDeleted,
      roles: invitation.invitationDetails.roles.map(r => ({
        id: r.id,
        name: r.name,
        description: r.description ?? null,
      })),
      groups: invitation.invitationDetails.groups.map(g => ({
        id: g.id,
        name: g.name,
        description: g.description ?? null,
      })),
      analytics: {
        totalUsage: invitation.analytics.totalUsage,
        lastUsedAt:
          invitation.analytics.lastUsedAt != null ? new Date(invitation.analytics.lastUsedAt).toISOString() : null,
        daysLeftToExpire: invitation.analytics.daysLeftToExpire,
      },
      recentUsages: invitation.recentUsages.map(u => ({
        usedAt: new Date(u.usedAt).toISOString(),
        location: u.location ?? null,
        count: u.count,
      })),
    },
  };
}

export function transformGuestInvitationToDetailsDTO(guestInvitation: GuestInvitationData): GuestInvitationDetailsDTO {
  return {
    id: guestInvitation.id.attributes.value,
    createdAt: guestInvitation.createdAt.toISOString(),
    updatedAt: guestInvitation.updatedAt.toISOString(),
    createdBy: guestInvitation.createdBy.attributes.value,
    updatedBy: guestInvitation.updatedBy.attributes.value,
    attributes: {
      tenantId: guestInvitation.tenantId.attributes.value,
      email: guestInvitation.email,
      token: guestInvitation.token,
      linkExpiresAt: guestInvitation.linkExpiresAt.toISOString(),
      accountExpiresAt: guestInvitation.accountExpiresAt.toISOString(),
      purpose: guestInvitation.purpose,
      acceptedAt: guestInvitation.acceptedAt?.toISOString() ?? null,
      acceptedUserId: guestInvitation.acceptedUserId?.attributes.value ?? null,
      revokedAt: guestInvitation.revokedAt?.toISOString() ?? null,
      revokedBy: guestInvitation.revokedBy?.attributes.value ?? null,
      roles: guestInvitation.roles.map(role => ({
        id: role.id.attributes.value,
        name: role.name,
        description: role.description,
      })),
      groups: guestInvitation.groups.map(group => ({
        id: group.id.attributes.value,
        name: group.name,
        description: group.description,
      })),
    },
  };
}

export interface ExportInvitationDTO {
  id: string;
  purpose?: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: string;
  revokedAt?: string;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
  roles?: string[];
  groups?: string[];
}

export function transformInvitationExportToDTO(item: Invitation): ExportInvitationDTO {
  return {
    id: item.id.attributes.value,
    ...(item.attributes.purpose != null ? { purpose: item.attributes.purpose } : {}),
    targetAudience: item.attributes.targetAudience,
    expiresAt: item.attributes.expiresAt.toISOString(),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    isDeleted: Boolean(item.isDeleted),
    ...(item.attributes.revokedAt != null ? { revokedAt: item.attributes.revokedAt.toISOString() } : {}),
    ...(item.attributes.lastUsedAt != null ? { lastUsedAt: item.attributes.lastUsedAt.toISOString() } : {}),
    ...(item.attributes.roleIds != null
      ? { roles: item.attributes.roleIds.map(roleId => roleId.attributes.value) }
      : {}),
    ...(item.attributes.groupIds != null
      ? { groups: item.attributes.groupIds.map(groupId => groupId.attributes.value) }
      : {}),
  };
}

export interface ExportGuestInvitationDTO {
  id: string;
  email: string;
  linkExpiresAt: string;
  accountExpiresAt: string;
  purpose?: string;
  acceptedAt?: string;
  acceptedUserId?: string;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
  roles?: string[];
  groups?: string[];
}

export function transformGuestInvitationExportToDTO(item: GuestInvitation): ExportGuestInvitationDTO {
  const base = {
    id: item.id.attributes.value,
    email: item.attributes.email,
    linkExpiresAt: item.attributes.linkExpiresAt.toISOString(),
    accountExpiresAt: item.attributes.accountExpiresAt.toISOString(),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    isDeleted: item.isDeleted,
  };

  return {
    ...base,
    ...(item.attributes.purpose != null ? { purpose: item.attributes.purpose } : {}),
    ...(item.attributes.acceptedAt != null ? { acceptedAt: item.attributes.acceptedAt.toISOString() } : {}),
    ...(item.attributes.acceptedUserId != null
      ? { acceptedUserId: item.attributes.acceptedUserId.attributes.value }
      : {}),
    ...(item.attributes.revokedAt != null ? { revokedAt: item.attributes.revokedAt.toISOString() } : {}),
    ...(item.attributes.roleIds != null
      ? { roles: item.attributes.roleIds.map(roleId => roleId.attributes.value) }
      : {}),
    ...(item.attributes.groupIds != null
      ? { groups: item.attributes.groupIds.map(groupId => groupId.attributes.value) }
      : {}),
  };
}
