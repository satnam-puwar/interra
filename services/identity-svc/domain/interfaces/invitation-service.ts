export type InvitationTargetAudience =
  | 'MY_AGENCY_USERS'
  | 'EXTERNAL_INTERRA_USERS'
  | 'ANY_AUTHENTICATED_USER';

export interface CreateInvitationLinkPayload {
  tenantId: string;
  purpose?: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: string; // ISO date string
  roleIds?: string[];
  groupIds?: string[];
  createdBy: string;
  updatedBy: string;
}

export interface InvitationLinkResponse {
  invitationData: {
    id: string;
    tenantId: string;
    purpose: string | null;
    token: string;
    targetAudience: InvitationTargetAudience;
    expiresAt: Date;
    revokedAt: Date | null;
    revokedBy: string | null;
    lastUsedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
    isDeleted: boolean;
    roleIds: string[];
    groupIds: string[];
  };
  invitationUrl: string;
}

export interface IInvitationService {
  createInvitationLink(payload: CreateInvitationLinkPayload): Promise<InvitationLinkResponse>;
}
