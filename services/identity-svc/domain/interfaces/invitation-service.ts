import type { UUID } from '@intterra/shared-domain/value-objects';

export type InvitationTargetAudience =
  | 'MY_AGENCY_USERS'
  | 'EXTERNAL_INTERRA_USERS'
  | 'ANY_AUTHENTICATED_USER';

export interface CreateInvitationLinkPayload {
  tenantId: string;
  purpose?: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: string; // ISO date string
  roleIds?: UUID[];
  groupIds?: UUID[];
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
    roleIds: UUID[];
    groupIds: UUID[];
  };
  invitationUrl: string;
}

export interface CreateGuestInvitationPayload {
  tenantId: string;
  emails: string[];
  linkExpiresAt: string; // ISO date string
  accountExpiresAt: string; // ISO date string
  purpose?: string;
  roleIds?: UUID[];
  groupIds?: UUID[];
  createdBy: string;
  updatedBy: string;
}

export interface GuestInvitationData {
  id: string;
  tenantId: string;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string | null;
  acceptedAt: Date | null;
  acceptedUserId: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
  roleIds: UUID[];
  groupIds: UUID[];
}

export interface GuestInvitationResponse {
  guestInvitations: GuestInvitationData[];
  invitationUrls: { email: string; url: string }[];
}

export interface IInvitationService {
  createInvitationLink(payload: CreateInvitationLinkPayload): Promise<InvitationLinkResponse>;
  createGuestInvitations(payload: CreateGuestInvitationPayload): Promise<GuestInvitationResponse>;
}
