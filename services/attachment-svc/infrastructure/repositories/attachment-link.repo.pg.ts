import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { IAttachmentLinkRepository } from '@domain/repositories/attachment-link.repo.interface';
import {
  AttachmentLink,
  type CreateAttachmentLinkRequest,
} from '@domain/entities/attachment-link.entity';
import type { AttachmentLinksTable } from '@infrastructure/database/schemas/attachment-links-table';

export class PgAttachmentLinkRepository implements IAttachmentLinkRepository {
  constructor(private readonly db: Kysely<AttachmentDatabase>) {}

  async create(request: CreateAttachmentLinkRequest): Promise<AttachmentLink> {
    const id = new UUID();
    const result = await this.db
      .insertInto('attachment.attachment_links')
      .values({
        id: id.attributes.value,
        tenantId: request.tenantId.attributes.value,
        attachmentId: request.attachmentId.attributes.value,
        entityType: request.entityType,
        entityId: request.entityId.attributes.value,
        metadata: JSON.stringify(request.metadata ?? {}),
        createdBy: request.createdBy.attributes.value,
        updatedBy: request.createdBy.attributes.value,
        version: 1,
        isDeleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return PgAttachmentLinkRepository.mapToEntity(result);
  }

  async findById(id: UUID, tenantId: UUID): Promise<AttachmentLink | null> {
    const result = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('isDeleted', '=', false)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();
    return result ? PgAttachmentLinkRepository.mapToEntity(result) : null;
  }

  async findByEntity(
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
  ): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('entityType', '=', entityType)
      .where('entityId', '=', entityId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .orderBy('createdAt', 'desc')
      .execute();
    return results.map(r => PgAttachmentLinkRepository.mapToEntity(r));
  }

  async findByAttachment(attachmentId: UUID, tenantId: UUID): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('attachmentId', '=', attachmentId.attributes.value)
      .where('isDeleted', '=', false)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();
    return results.map(r => PgAttachmentLinkRepository.mapToEntity(r));
  }

  async delete(id: UUID, principal: Principal, tenantId: UUID): Promise<void> {
    await this.db.transaction().execute(async trx => {
      await trx
        .updateTable('attachment.attachment_links')
        .set({
          isDeleted: true,
          updatedBy: principal.userId.attributes.value,
          updatedAt: new Date(),
          version: sql`version + 1`,
        })
        .where('id', '=', id.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // get the attachment id
      const linkRow = await trx
        .selectFrom('attachment.attachment_links')
        .select('attachmentId')
        .where('id', '=', id.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();
      if (!linkRow) return;

      const { attachmentId } = linkRow;

      // check to see if there are any other links for the attachment
      const hasOtherLinks = await trx
        .selectFrom('attachment.attachment_links')
        .select('id')
        .where('attachmentId', '=', attachmentId)
        .where('isDeleted', '=', false)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // if there are no more active links then delete the attachment too
      if (hasOtherLinks.length === 0) {
        await trx
          .updateTable('attachment.attachments')
          .set({
            isDeleted: true,
            updatedBy: principal.userId.attributes.value,
            updatedAt: sql`now()`,
            version: sql`version + 1`,
          })
          .where('id', '=', attachmentId)
          .where('tenantId', '=', tenantId.attributes.value)
          .execute();
      }
    });
  }

  private static mapToEntity(row: Selectable<AttachmentLinksTable>): AttachmentLink {
    let metadataObj: Record<string, unknown> = {};
    if (typeof row.metadata === 'string') {
      try {
        metadataObj = JSON.parse(row.metadata);
      } catch {
        metadataObj = {};
      }
    } else if (typeof row.metadata === 'object' && row.metadata !== null) {
      metadataObj = row.metadata;
    }

    return AttachmentLink.create(
      {
        tenantId: new UUID(row.tenantId),
        attachmentId: new UUID(row.attachmentId),
        entityType: row.entityType,
        entityId: new UUID(row.entityId),
        metadata: metadataObj,
        version: row.version,
      },
      {
        id: new UUID(row.id),
        createdBy: new UUID(row.createdBy),
        createdAt: new Date(row.createdAt),
        updatedBy: new UUID(row.updatedBy),
        updatedAt: new Date(row.updatedAt),
        isDeleted: row.isDeleted,
      },
    );
  }
}
