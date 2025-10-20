import type { Kysely } from 'kysely';
import type { Principal } from '@intterra/authz';
import type { AttachmentDatabase } from '../database/database';
import type { IAttachmentLinkRepository } from '../../domain/repositories/attachment-link.repo.interface';
import type { AttachmentLink, CreateAttachmentLinkRequest } from '../../domain/entities/attachment-link.entity';
import { randomUUID } from 'crypto';

export class KyselyAttachmentLinkRepository implements IAttachmentLinkRepository {
  constructor(private db: Kysely<AttachmentDatabase>) {}

  async create(request: CreateAttachmentLinkRequest, principal: Principal): Promise<AttachmentLink> {
    const id = randomUUID();

    const result = await this.db
      .insertInto('attachment.attachment_links')
      .values({
        id,
        tenantId: request.tenantId,
        attachmentId: request.attachmentId,
        entityType: request.entityType,
        entityId: request.entityId,
        metadata: request.metadata ? JSON.stringify(request.metadata) : null,
        createdBy: request.createdBy,
        modifiedBy: request.createdBy,
        version: 1,
        deleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapToEntity(result);
  }

  async findById(id: string, principal: Principal): Promise<AttachmentLink | null> {
    const result = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('id', '=', id)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByEntity(
    entityType: string,
    entityId: string,
    tenantId: string,
    principal: Principal,
  ): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('entityType', '=', entityType)
      .where('entityId', '=', entityId)
      .where('tenantId', '=', tenantId)
      .where('deleted', '=', false)
      .orderBy('createdAt', 'desc')
      .execute();

    return results.map((r) => this.mapToEntity(r));
  }

  async findByAttachment(attachmentId: string, principal: Principal): Promise<AttachmentLink[]> {
    const results = await this.db
      .selectFrom('attachment.attachment_links')
      .selectAll()
      .where('attachmentId', '=', attachmentId)
      .where('deleted', '=', false)
      .execute();

    return results.map((r) => this.mapToEntity(r));
  }

  async softDelete(id: string, principal: Principal): Promise<void> {
    await this.db
      .updateTable('attachment.attachment_links')
      .set({
        deleted: true,
        modifiedBy: principal.userId,
        version: this.db.raw('version + 1'),
      })
      .where('id', '=', id)
      .execute();
  }

  private mapToEntity(row: any): AttachmentLink {
    return {
      id: row.id,
      tenantId: row.tenantId,
      attachmentId: row.attachmentId,
      entityType: row.entityType,
      entityId: row.entityId,
      metadata: row.metadata ? (typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata) : undefined,
      createdAt: new Date(row.createdAt),
      createdBy: row.createdBy,
      modifiedAt: new Date(row.modifiedAt),
      modifiedBy: row.modifiedBy,
      version: row.version,
      deleted: row.deleted,
    };
  }
}
