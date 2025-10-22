import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { UUID as UUIDClass } from '@intterra/shared-domain/value-objects';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { IAttachmentLinkRepository } from '@domain/repositories/attachment-link.repo.interface';
import type {
  AttachmentLink,
  CreateAttachmentLinkRequest,
} from '@domain/entities/attachment-link.entity';
import type { AttachmentLinksTable } from '@infrastructure/database/schemas/attachment-links-table';

export class KyselyAttachmentLinkRepository implements IAttachmentLinkRepository {
  constructor(private readonly db: Kysely<AttachmentDatabase>) {}

  async create(
    request: CreateAttachmentLinkRequest,
    _principal: Principal,
  ): Promise<AttachmentLink> {
    const id = new UUIDClass();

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
        modifiedBy: request.createdBy.attributes.value,
        version: 1,
        deleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return KyselyAttachmentLinkRepository.mapToEntity(result);
  }

  async findById(id: UUID, _principal: Principal): Promise<AttachmentLink | null> {
    const result = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? KyselyAttachmentLinkRepository.mapToEntity(result) : null;
  }

  async findByEntity(
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
    _principal: Principal,
  ): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('entityType', '=', entityType)
      .where('entityId', '=', entityId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deleted', '=', false)
      .orderBy('createdAt', 'desc')
      .execute();

    return results.map(r => KyselyAttachmentLinkRepository.mapToEntity(r));
  }

  async findByAttachment(attachmentId: UUID, _principal: Principal): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('attachmentId', '=', attachmentId.attributes.value)
      .where('deleted', '=', false)
      .execute();

    return results.map(r => KyselyAttachmentLinkRepository.mapToEntity(r));
  }

  async softDelete(id: UUID, principal: Principal): Promise<void> {
    await this.db
      .updateTable('attachment.attachment_links')
      .set({
        deleted: true,
        modifiedBy: principal.userId.attributes.value,
        modifiedAt: new Date(),
        version: sql`version + 1`,
      })
      .where('id', '=', id.attributes.value)
      .execute();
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

    return {
      id: new UUID(row.id),
      tenantId: new UUID(row.tenantId),
      attachmentId: new UUID(row.attachmentId),
      entityType: row.entityType,
      entityId: new UUID(row.entityId),
      metadata: metadataObj,
      createdAt: new Date(row.createdAt),
      createdBy: new UUID(row.createdBy),
      modifiedAt: new Date(row.modifiedAt),
      modifiedBy: new UUID(row.modifiedBy),
      version: row.version,
      deleted: row.deleted,
    };
  }
}
