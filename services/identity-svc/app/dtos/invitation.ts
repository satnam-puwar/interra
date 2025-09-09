import type { InvitationData } from '@domain/interfaces/invitation-repo';
import type { InvitationTargetAudience } from '@domain/interfaces/invitation-service';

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
