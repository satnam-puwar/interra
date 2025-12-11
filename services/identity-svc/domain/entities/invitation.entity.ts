import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { InvitationTargetAudience } from '../interfaces/invitation-service';

export interface InvitationAttributes {
  tenantId: UUID;
  purpose: string | null;
  token: string;
  targetAudience: InvitationTargetAudience;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedBy: string | null;
  lastUsedAt: Date | null;
  roleIds?: UUID[];
  groupIds?: UUID[];
}

export class Invitation extends Entity<InvitationAttributes> {
  static create(attributes: InvitationAttributes, createdBy: UUID, updatedBy: UUID, id: UUID): Invitation {
    return new Invitation(
      {
        tenantId: attributes.tenantId,
        purpose: attributes.purpose,
        token: attributes.token,
        targetAudience: attributes.targetAudience,
        expiresAt: attributes.expiresAt,
        revokedAt: attributes.revokedAt ?? null,
        revokedBy: attributes.revokedBy ?? null,
        lastUsedAt: attributes.lastUsedAt ?? null,
        roleIds: attributes.roleIds ?? [],
        groupIds: attributes.groupIds ?? [],
      },
      {
        id: id,
        createdBy,
        updatedBy,
      },
    );
  }

  revoke(actorId: UUID, when?: Date): void {
    this.attributes.revokedAt = when ?? new Date();
    // store as primitive string id
    this.attributes.revokedBy = actorId.attributes.value;
    this.touch(actorId);
  }

  updateLastUsed(actorId: UUID, when?: Date): void {
    this.attributes.lastUsedAt = when ?? new Date();
    this.touch(actorId);
  }

  extendExpiry(newExpiry: Date, actorId: UUID): void {
    if (isNaN(newExpiry.getTime())) throw new Error('Invalid expiry date');
    this.attributes.expiresAt = newExpiry;
    this.touch(actorId);
  }
}
