import type { Kysely } from 'kysely';
import type { Principal } from '@intterra/authz';
import type { AttachmentDatabase } from '../database/database';
import type { IAttachmentRepository } from '../../domain/repositories/attachment.repo.interface';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '../../domain/entities/attachment.entity';
import type { PaginatedResult } from '../../domain/entities/paginated-result';
import { randomUUID } from 'crypto';

export class KyselyAttachmentRepository implements IAttachmentRepository {
  constructor(private db: Kysely<AttachmentDatabase>) {}

  async create(request: CreateAttachmentRequest, principal: Principal): Promise<Attachment> {
    const id = randomUUID();
    const now = new Date();

    const result = await this.db
      .insertInto('attachment.attachments')
      .values({
        id,
        tenantId: request.tenantId,
        storageUri: request.storageUri as string, // Will be set by caller
        fileName: request.fileName,
        fileDescription: request.fileDescription ?? null,
        fileSize: request.fileBuffer.length,
        fileHash: request.fileHash as string, // Will be set by caller
        contentType: request.contentType,
        createdBy: request.createdBy,
        modifiedBy: request.createdBy,
        version: 1,
        deleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapToEntity(result);
  }

  async findById(id: string, principal: Principal): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('id', '=', id)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
  ): Promise<PaginatedResult<Attachment>> {
    let query = this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('tenantId', '=', criteria.tenantId);

    if (!criteria.includeDeleted) {
      query = query.where('deleted', '=', false);
    }

    if (criteria.contentType) {
      query = query.where('contentType', '=', criteria.contentType);
    }

    if (criteria.fromDate) {
      query = query.where('createdAt', '>=', criteria.fromDate);
    }

    if (criteria.toDate) {
      query = query.where('createdAt', '<=', criteria.toDate);
    }

    if (criteria.entityType && criteria.entityId) {
      // Join with attachment_links to filter by entity
      query = query
        .innerJoin('attachment.attachment_links as al', 'al.attachmentId', 'attachment.attachments.id')
        .where('al.entityType', '=', criteria.entityType)
        .where('al.entityId', '=', criteria.entityId)
        .where('al.deleted', '=', false);
    }

    if (criteria.cursor) {
      const cursorData = this.decodeCursor(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        query = query
          .where('createdAt', '>', cursorData.createdAt)
          .orWhere((eb) =>
            eb.and([
              eb('createdAt', '=', cursorData.createdAt),
              eb('id', '>', cursorData.id),
            ]),
          );
      } else {
        query = query
          .where('createdAt', '<', cursorData.createdAt)
          .orWhere((eb) =>
            eb.and([
              eb('createdAt', '=', cursorData.createdAt),
              eb('id', '<', cursorData.id),
            ]),
          );
      }
    }

    // Apply ordering
    query = query.orderBy('createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc').orderBy('id', 'asc');

    // Fetch one more than limit to check if there are more results
    const limit = Math.min(criteria.limit, 1000);
    const results = await query.limit(limit + 1).execute();

    const hasMore = results.length > limit;
    const data = results.slice(0, limit).map((r) => this.mapToEntity(r));

    let nextCursor: string | undefined;
    if (hasMore && data.length > 0) {
      const lastItem = data[data.length - 1];
      nextCursor = this.encodeCursor({
        createdAt: lastItem.createdAt,
        id: lastItem.id,
      });
    }

    return {
      data,
      pagination: {
        limit,
        hasMore,
        nextCursor,
        totalCount: undefined, // Not calculated for performance
      },
    };
  }

  async update(id: string, updates: Partial<Attachment>, principal: Principal): Promise<Attachment> {
    const result = await this.db
      .updateTable('attachment.attachments')
      .set({
        ...updates,
        modifiedBy: principal.userId,
        version: this.db.raw('version + 1'),
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapToEntity(result);
  }

  async softDelete(id: string, principal: Principal): Promise<void> {
    await this.db
      .updateTable('attachment.attachments')
      .set({
        deleted: true,
        modifiedBy: principal.userId,
        version: this.db.raw('version + 1'),
      })
      .where('id', '=', id)
      .execute();
  }

  async findByHash(hash: string, tenantId: string, principal: Principal): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('fileHash', '=', hash)
      .where('tenantId', '=', tenantId)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  private mapToEntity(row: any): Attachment {
    return {
      id: row.id,
      tenantId: row.tenantId,
      storageUri: row.storageUri,
      fileName: row.fileName,
      fileDescription: row.fileDescription,
      fileSize: Number(row.fileSize),
      fileHash: row.fileHash,
      contentType: row.contentType,
      createdAt: new Date(row.createdAt),
      createdBy: row.createdBy,
      modifiedAt: new Date(row.modifiedAt),
      modifiedBy: row.modifiedBy,
      version: row.version,
      deleted: row.deleted,
    };
  }

  private encodeCursor(data: { createdAt: Date; id: string }): string {
    return Buffer.from(
      JSON.stringify({
        createdAt: data.createdAt.toISOString(),
        id: data.id,
      }),
    ).toString('base64');
  }

  private decodeCursor(cursor: string): { createdAt: Date; id: string } {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'));
    return {
      createdAt: new Date(decoded.createdAt),
      id: decoded.id,
    };
  }
}