// domain/interfaces/invitation-repo.ts

import type { UUID } from '@intterra/shared-domain/value-objects';
import type { InvitationTargetAudience } from './invitation-service';
import type { Principal } from '@intterra/authz';

export interface CreateInvitationData {
  tenantId: UUID;
  purpose?: string | undefined;
  token: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds?: UUID[] | undefined;
  groupIds?: UUID[] | undefined;
}

export interface InvitationData {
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
}

export interface CreateGuestInvitationData {
  tenantId: UUID;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose?: string | undefined;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds?: UUID[] | undefined;
  groupIds?: UUID[] | undefined;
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
}

export interface GuestInvitationRepoQuery {
  tenantId: string;
  pagination: {
    page: number;
    limit: number;
    offset: number;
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

export interface GuestInvitationRepoResult {
  guestInvitations: GuestInvitationData[];
  total: number;
  analytics: {
    totalInvitations: number;
    pending: number;
    accepted: number;
    expired: number;
  };
}

export interface UserInvitationRepoQuery {
  tenantId: string;
  pagination: {
    page: number;
    limit: number;
    offset: number;
  };
  filters?: {
    status?: ('pending' | 'revoked' | 'expired')[];
    roleIds?: string[];
    groupIds?: string[];
  };
  sort?: {
    field: 'expiresAt' | 'createdAt' | 'lastUsedAt';
    direction: 'asc' | 'desc';
  };
  search?: string;
}

export interface UserInvitationData {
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
}

export interface UserInvitationRepoResult {
  userInvitations: UserInvitationData[];
  total: number;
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

export interface IInvitationRepository {
  createInvitation(data: CreateInvitationData): Promise<InvitationData>;
  getInvitationByToken(token: string): Promise<InvitationData | null>;
  getInvitationById(id: UUID): Promise<InvitationData | null>;
  revokeInvitation(id: UUID, revokedBy: UUID): Promise<InvitationData>;
  updateLastUsed(id: UUID): Promise<void>;

  createGuestInvitation(data: CreateGuestInvitationData): Promise<GuestInvitationData>;
  getGuestInvitationByToken(token: string): Promise<GuestInvitationData | null>;
  getGuestInvitationById(id: UUID): Promise<GuestInvitationData | null>;
  getGuestInvitations(query: GuestInvitationRepoQuery): Promise<GuestInvitationRepoResult>;
  getActiveGuestInvitationsByEmail(tenantId: UUID, email: string): Promise<GuestInvitationData[]>;
  getUserInvitations(query: UserInvitationRepoQuery): Promise<UserInvitationRepoResult>;
  revokeInvitations(ids: UUID[], tenantId: UUID, revokedBy: UUID): Promise<void>;
  deleteInvitations(ids: UUID[], tenantId: UUID): Promise<void>;
  extendInvitationExpiration(
    expiresAt: Date,
    invitationIds: UUID[],
    principal: Principal,
  ): Promise<void>;
  getUserInvitationByToken(token: string): Promise<InvitationData | null>;
  createInvitationUsageRecord(invitationId: UUID, userId: UUID): Promise<void>;
  assignRolesToUser(userId: UUID, roleIds: UUID[]): Promise<void>;
  assignGroupsToUser(userId: UUID, groupIds: UUID[]): Promise<void>;
  getAllInvitationsForTenant(
    tenantId: UUID,
    type: 'user' | 'guest',
  ): Promise<(InvitationData | GuestInvitationData)[]>;
}
