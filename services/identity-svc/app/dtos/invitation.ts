import type { InvitationData, GuestInvitationData } from '@domain/interfaces/invitation-repo';
import type {
  InvitationTargetAudience,
  GuestInvitationResponse,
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

export function transformInvitationToDTO(
  invitation: InvitationData,
  invitationUrl: string,
): InvitationDTO {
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
    purpose: string | null;
    acceptedAt: string | null;
    acceptedUserId: string | null;
    revokedAt: string | null;
    revokedBy: string | null;
    roleIds: string[];
    groupIds: string[];
  };
}

export interface GuestInvitationResponseDTO {
  guestInvitations: GuestInvitationDTO[];
  invitationUrls: { email: string; url: string }[];
}

export function transformGuestInvitationToDTO(
  guestInvitation: GuestInvitationData,
): GuestInvitationDTO {
  return {
    id: guestInvitation.id,
    createdAt: guestInvitation.createdAt.toISOString(),
    updatedAt: guestInvitation.updatedAt.toISOString(),
    createdBy: guestInvitation.createdBy,
    updatedBy: guestInvitation.updatedBy,
    attributes: {
      tenantId: guestInvitation.tenantId,
      email: guestInvitation.email,
      token: guestInvitation.token,
      linkExpiresAt: guestInvitation.linkExpiresAt.toISOString(),
      accountExpiresAt: guestInvitation.accountExpiresAt.toISOString(),
      purpose: guestInvitation.purpose,
      acceptedAt: guestInvitation.acceptedAt?.toISOString() ?? null,
      acceptedUserId: guestInvitation.acceptedUserId,
      revokedAt: guestInvitation.revokedAt?.toISOString() ?? null,
      revokedBy: guestInvitation.revokedBy,
      roleIds: guestInvitation.roleIds.map(id => id.attributes.value),
      groupIds: guestInvitation.groupIds.map(id => id.attributes.value),
    },
  };
}

export function transformGuestInvitationResponseToDTO(
  response: GuestInvitationResponse,
): GuestInvitationResponseDTO {
  return {
    guestInvitations: response.guestInvitations.map(transformGuestInvitationToDTO),
    invitationUrls: response.invitationUrls,
  };
}
