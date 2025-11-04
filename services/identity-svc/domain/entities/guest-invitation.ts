import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GuestInvitationAttributes {
  tenantId: string;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string;
  acceptedAt: Date | null;
  acceptedUserId: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  emailVerificationToken: string | null;
}

export class GuestInvitation extends Entity<GuestInvitationAttributes> {
  static create(
    attributes: GuestInvitationAttributes,
    createdBy: UUID,
    updatedBy: UUID,
  ): GuestInvitation {
    return new GuestInvitation(
      {
        tenantId: attributes.tenantId,
        email: attributes.email,
        token: attributes.token,
        linkExpiresAt: attributes.linkExpiresAt,
        accountExpiresAt: attributes.accountExpiresAt,
        purpose: attributes.purpose,
        acceptedAt: attributes.acceptedAt,
        acceptedUserId: attributes.acceptedUserId,
        revokedAt: attributes.revokedAt,
        revokedBy: attributes.revokedBy,
        emailVerificationToken: attributes.emailVerificationToken,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  extendLinkExpiry(newExpiry: Date, actorId: UUID): void {
    this.attributes.linkExpiresAt = newExpiry;
    this.touch(actorId);
  }
}
