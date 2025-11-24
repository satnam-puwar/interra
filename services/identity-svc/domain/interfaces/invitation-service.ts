import type { UUID } from '@intterra/shared-domain/value-objects';
import type { UserInvitationRepoQuery, UserInvitationData } from './invitation-repo';
import type { Principal } from '@intterra/authz';
import type { GuestInvitation, Invitation } from '@domain/entities';
// Domain-level payload (decoupled from application layer DTO)

// TODO: Need to replace all the DTOs with entity later
export interface CreateGuestUserPayload {
  email: string;
  firstName?: string;
  lastName?: string;
  temporaryPassword?: string;
}

export type InvitationTargetAudience =
  | 'MY_AGENCY_USERS'
  | 'EXTERNAL_INTERRA_USERS'
  | 'ANY_AUTHENTICATED_USER';

export interface CreateInvitationLinkPayload {
  tenantId: string;
  purpose: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: string;
  roleIds: UUID[];
  groupIds: UUID[];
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
  purpose: string;
  roleIds: UUID[];
  groupIds: UUID[];
  createdBy: string;
  updatedBy: string;
}

export interface GuestInvitationDetails {
  id: UUID;
  tenantId: UUID;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string | null;
  acceptedAt: Date | null;
  acceptedUserId: UUID | null;
  revokedAt: Date | null;
  revokedBy: UUID | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  isDeleted: boolean;
  roles: {
    id: UUID;
    name: string;
    description: string | null;
  }[];
  groups: {
    id: UUID;
    name: string;
    description: string | null;
  }[];
}

export interface GuestInvitationResponse {
  guestInvitations: GuestInvitationDetails[];
  invitationUrls: { email: string; url: string }[];
}

export interface GuestInvitationServiceQuery {
  tenantId: string;
  pagination: {
    page: number;
    limit: number;
  };
  filters?: {
    status?: ('pending' | 'accepted' | 'revoked' | 'expired')[];
    roleIds?: string[];
    groupIds?: string[];
    email?: string;
  };
  sort?: {
    field: 'email' | 'createdAt' | 'linkExpiresAt' | 'accountExpiresAt' | 'acceptedAt';
    direction: 'asc' | 'desc';
  };
  search?: string;
}

export interface GuestInvitationServiceResponse {
  guestInvitations: GuestInvitationDetails[];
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

export interface UserInvitationServiceResponse {
  userInvitations: UserInvitationData[];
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

export interface UserInvitationDetails {
  invitationDetails: {
    id: UUID;
    tenantId: UUID;
    purpose: string | null;
    token: string;
    targetAudience: InvitationTargetAudience;
    expiresAt: Date;
    revokedAt: Date | null;
    lastUsedAt: Date | null;
    createdAt: Date;
    isDeleted: boolean;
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
  };
  analytics: {
    totalUsage: number;
    lastUsedAt: Date | null;
    daysLeftToExpire: number | null; // null if already expired
  };
  recentUsages: {
    usedAt: Date;
    location: string | null;
    count: number;
  }[];
}

export interface IInvitationService {
  createInvitationLink(payload: CreateInvitationLinkPayload): Promise<InvitationLinkResponse>;
  createGuestInvitations(payload: CreateGuestInvitationPayload): Promise<GuestInvitationResponse>;
  getGuestInvitations(query: GuestInvitationServiceQuery): Promise<GuestInvitationServiceResponse>;
  getUserInvitations(query: UserInvitationRepoQuery): Promise<UserInvitationServiceResponse>;
  extendGuestInvitationExpiry(
    ids: UUID[],
    newExpiry: Date,
    principal: Principal,
    tenantId: UUID,
  ): Promise<void>;
  deleteGuestInvitations(ids: UUID[], principal: Principal, tenantId: UUID): Promise<void>;
  revokeInvitations(invitationIds: UUID[], tenantId: UUID, principal: Principal): Promise<void>;
  deleteInvitations(invitationIds: UUID[], tenantId: UUID, principal: Principal): Promise<void>;
  extendInvitationExpiration(
    newExpiresAt: Date,
    invitationIds: UUID[],
    principal: Principal,
  ): Promise<void>;
  acceptInvitation(token: string, principal: Principal, resolvedTenantId: UUID): Promise<void>;
  exportInvitations(tenantId: UUID, principal: Principal): Promise<Invitation[]>;
  exportGuestInvitations(resolvedTenantId: UUID, principal: Principal): Promise<GuestInvitation[]>;
  getInvitationById(
    id: UUID,
    principal: Principal,
    tenantId: UUID,
  ): Promise<UserInvitationDetails | null>;
  getGuestInvitationById(
    id: UUID,
    principal: Principal,
    tenantId: UUID,
  ): Promise<GuestInvitationDetails | null>;
  revokeGuestInvitation(
    invitationIds: UUID[],
    principal: Principal,
    tenantId: UUID,
  ): Promise<GuestInvitationDetails[]>;
  getGuestInvitationByToken(
    token: string,
  ): Promise<{ token: string; email: string; agency: string } | null>;
  acceptGuestInvitation(token: string, payload: CreateGuestUserPayload): Promise<void>;
  verifyGuestInvitationToken(token: string): Promise<boolean>;
}
