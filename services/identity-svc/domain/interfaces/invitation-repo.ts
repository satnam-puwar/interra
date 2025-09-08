// domain/interfaces/invitation-repo.ts

import type { UUID } from '@intterra/shared-domain/value-objects';
import type { InvitationTargetAudience } from './invitation-service';

export interface CreateInvitationData {
  tenantId: UUID;
  purpose?: string | undefined;
  token: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  roleIds?: string[] | undefined;
  groupIds?: string[] | undefined;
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
  roleIds: string[];
  groupIds: string[];
}

export interface IInvitationRepository {
  createInvitation(data: CreateInvitationData): Promise<InvitationData>;
  getInvitationByToken(token: string): Promise<InvitationData | null>;
  getInvitationById(id: UUID): Promise<InvitationData | null>;
  revokeInvitation(id: UUID, revokedBy: UUID): Promise<InvitationData>;
  updateLastUsed(id: UUID): Promise<void>;
}
