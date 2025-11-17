// domain/interfaces/invitation-repo.ts

import type { UUID } from '@intterra/shared-domain/value-objects';
import type { InvitationTargetAudience, UserInvitationDetails } from './invitation-service';
import type { Principal } from '@intterra/authz';

export interface CreateInvitationData {
  tenantId: UUID;
  purpose: string;
  token: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds: UUID[];
  groupIds: UUID[];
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

export interface ExportInvitationResponse {
  purpose: string | null;
  targetAudience: InvitationTargetAudience;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  roles: string;
  groups: string;
}

export interface CreateGuestInvitationData {
  tenantId: UUID;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds: UUID[];
  groupIds: UUID[];
}

export interface GuestInvitationData {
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

export interface ExportGuestInvitationResponse {
  email: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string | null;
  acceptedAt: Date | null;
  acceptedUserId: UUID | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  roles: string;
  groups: string;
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

export interface GetGuestInvitationById {
  id: UUID;
  email: string;
  linkExpiresAt: string;
  accountExpiresAt: string | null;
  acceptedAt: string | null;
  revokedAt: string | null;
}

export interface IInvitationRepository {
  createInvitation(data: CreateInvitationData): Promise<InvitationData>;
  getInvitationByToken(token: string): Promise<InvitationData | null>;
  getInvitationById(id: UUID): Promise<InvitationData | null>;
  revokeInvitation(id: UUID, revokedBy: UUID): Promise<InvitationData>;
  updateLastUsed(id: UUID): Promise<void>;
  /**
   * Batch create or update guest invitations.
   * - For creates, pass objects matching CreateGuestInvitationData with an additional `type: 'create'`.
   * - For updates, pass objects with `type: 'update'`, `id` and a `patch` containing fields to update.
   */
  saveMany(
    items: Array<
      | (CreateGuestInvitationData & { type: 'create' })
      | { type: 'update'; id: UUID; patch: Partial<CreateGuestInvitationData> }
    >,
  ): Promise<GuestInvitationData[]>;
  getGuestInvitationByToken(token: string): Promise<{ id: UUID; token: string; email: string; agency: string } | null>;
  getGuestInvitationById(id: UUID, tenantId: UUID): Promise<GuestInvitationData | null>;
  getGuestInvitations(query: GuestInvitationRepoQuery): Promise<GuestInvitationRepoResult>;
  getActiveGuestInvitationsByEmail(tenantId: UUID, email: string): Promise<GuestInvitationData[]>;
  getUserInvitations(query: UserInvitationRepoQuery): Promise<UserInvitationRepoResult>;
  revokeInvitations(ids: UUID[], tenantId: UUID, revokedBy: UUID): Promise<void>;
  deleteInvitations(ids: UUID[], tenantId: UUID): Promise<void>;
  deleteGuestInvitations(ids: UUID[], deletedBy: UUID, tenantId: UUID): Promise<void>;
  extendInvitationExpiration(expiresAt: Date, invitationIds: UUID[], principal: Principal): Promise<void>;
  getUserInvitationByToken(token: string): Promise<InvitationData | null>;
  createInvitationUsageRecord(invitationId: UUID, userId: UUID): Promise<void>;
  assignRolesToUser(userId: UUID, roleIds: UUID[]): Promise<void>;
  assignGroupsToUser(userId: UUID, groupIds: UUID[]): Promise<void>;
  getAllInvitationsForTenant(tenantId: UUID): Promise<InvitationData[]>;
  getAllGuestInvitationsForTenant(tenantId: UUID): Promise<GuestInvitationData[]>;
  markGuestInvitationAsAccepted(
    id: UUID,
    userId: UUID,
    acceptedAt: Date,
    emailVerificationToken: string,
  ): Promise<GuestInvitationData>;
  verifyGuestTokenAndGetDetails(token: string): Promise<GuestInvitationData | null>;
  getInvitationWithUsages(id: UUID, tenantId: UUID): Promise<UserInvitationDetails | null>;
  revokeGuestInvitation(invitationIds: UUID[], revokedBy: UUID, tenantId: UUID): Promise<GuestInvitationData[]>;
  getGuestInvitationsById(ids: UUID[], tenantId: UUID): Promise<GetGuestInvitationById[] | []>;
}
